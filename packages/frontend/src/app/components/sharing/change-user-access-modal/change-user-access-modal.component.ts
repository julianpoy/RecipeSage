import {
  ChangeDetectionStrategy,
  Component,
  Input,
  inject,
  type OnInit,
} from "@angular/core";
import {
  IonButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonItem,
  IonItemGroup,
  IonLabel,
  IonList,
  IonListHeader,
  IonRadio,
  IonRadioGroup,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ModalController,
  type RadioGroupCustomEvent,
} from "@ionic/angular";
import type { RecipeShareSummary, UserPublic } from "@recipesage/prisma";
import { addIcons } from "ionicons";
import {
  calendarOutline,
  cartOutline,
  closeOutline,
  documentTextOutline,
  folderOutline,
  personOutline,
  pricetagOutline,
} from "ionicons/icons";

import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { SharingService } from "../../../services/sharing/sharing.service";
import { ServerActionsService } from "../../../services/server-actions.service";
import { SharingAlertsService } from "../../../services/sharing/sharing-alerts.service";
import type { ShoppingListOrMealPlanReference } from "../../../utils/sharing/ShoppingListOrMealPlanReference";
import type { ShareableRecipes } from "../../../utils/sharing/ShareableRecipes";
import { createBusyState } from "../../../utils/createBusyState";
import { getShareableRecipes } from "../../../utils/sharing/getShareableRecipes";
import { getRecipeShareTarget } from "../../../utils/sharing/getRecipeShareTarget";

type AccessLevel = RecipeShareSummary["accessLevel"] | "NONE";

@Component({
  standalone: true,
  selector: "change-user-access-modal",
  templateUrl: "change-user-access-modal.component.html",
  styleUrls: ["change-user-access-modal.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    IonButton,
    IonButtons,
    IonContent,
    IonFooter,
    IonHeader,
    IonIcon,
    IonItem,
    IonItemGroup,
    IonLabel,
    IonList,
    IonListHeader,
    IonRadio,
    IonRadioGroup,
    IonSpinner,
    IonTitle,
    IonToolbar,
  ],
})
export class ChangeUserAccessModalComponent implements OnInit {
  private modalCtrl = inject(ModalController);
  private sharingService = inject(SharingService);
  private serverActionsService = inject(ServerActionsService);
  private sharingAlertsService = inject(SharingAlertsService);

  @Input({ required: true }) user!: UserPublic;
  @Input() initialRecipeShares: RecipeShareSummary[] = [];
  @Input() listOrPlan?: ShoppingListOrMealPlanReference;
  @Input() openedFromItem?: ShareableRecipes;
  @Input() canOpenProfile = false;

  recipeShares: RecipeShareSummary[] = [];
  accessLevelById: Record<string, AccessLevel> = {};
  saving = createBusyState();
  private modal?: HTMLIonModalElement;

  constructor() {
    addIcons({
      calendarOutline,
      cartOutline,
      closeOutline,
      documentTextOutline,
      folderOutline,
      personOutline,
      pricetagOutline,
    });
  }

  ngOnInit() {
    this.recipeShares = this.initialRecipeShares;
    for (const recipeShare of this.recipeShares) {
      this.accessLevelById[recipeShare.id] = recipeShare.accessLevel;
    }
    if (this.listOrPlan) {
      this.accessLevelById[this.listOrPlan.id] = "EDITOR";
    }
  }

  async ionViewDidEnter() {
    this.modal = await this.modalCtrl.getTop();
    if (!this.modal) return;

    this.modal.canDismiss = async (_data, role) => {
      if (role === "closed") return true;
      this.close();
      return false;
    };
  }

  get openedFromTitle() {
    return this.openedFromItem && this.openedFromItem.type !== "ALL_RECIPES"
      ? this.openedFromItem.title
      : "";
  }

  private get changedRecipeShares() {
    return this.recipeShares.filter(
      (recipeShare) =>
        this.accessLevelById[recipeShare.id] !== recipeShare.accessLevel,
    );
  }

  private get endedRecipeShares() {
    return this.changedRecipeShares.filter(
      ({ id }) => this.accessLevelById[id] === "NONE",
    );
  }

  private get recipeSharesWithNewAccessLevel() {
    return this.changedRecipeShares.flatMap((recipeShare) => {
      const accessLevel = this.accessLevelById[recipeShare.id];
      return accessLevel === "NONE" ? [] : { ...recipeShare, accessLevel };
    });
  }

  private get isListOrPlanShareEnding() {
    return (
      !!this.listOrPlan && this.accessLevelById[this.listOrPlan.id] === "NONE"
    );
  }

  get hasChanges() {
    return this.changedRecipeShares.length > 0 || this.isListOrPlanShareEnding;
  }

  onAccessLevelChange(id: string, event: RadioGroupCustomEvent<AccessLevel>) {
    this.accessLevelById[id] = event.detail.value;
  }

  async save() {
    if (this.saving.busy() || !(await this.confirmChanges())) return;

    const isSaved = await this.saving.run(() => this.saveChanges());
    if (isSaved) this.dismiss();
  }

  private async confirmChanges(): Promise<boolean> {
    if (this.listOrPlan && this.isListOrPlanShareEnding) {
      return this.sharingAlertsService.confirmStopSharingListOrPlan(
        this.user,
        this.listOrPlan,
      );
    }

    return (
      (await this.confirmEnding(this.endedRecipeShares)) &&
      (await this.confirmChangeForAllSharedRecipes(
        this.recipeSharesWithNewAccessLevel,
      ))
    );
  }

  private async saveChanges(): Promise<boolean> {
    const { listOrPlan, endedRecipeShares, recipeSharesWithNewAccessLevel } =
      this;
    if (listOrPlan && this.isListOrPlanShareEnding) {
      const updated = await this.sharingService.updateCollaborators(
        listOrPlan,
        { removeUserIds: [this.user.id] },
      );
      return !!updated;
    }

    if (endedRecipeShares.length) {
      const deleted =
        await this.serverActionsService.recipeShares.deleteRecipeShares({
          ids: endedRecipeShares.map(({ id }) => id),
        });
      if (!deleted) return false;

      this.recipeShares = this.recipeShares.filter(
        (recipeShare) => !endedRecipeShares.includes(recipeShare),
      );
    }

    if (!recipeSharesWithNewAccessLevel.length) return true;

    const saved =
      await this.serverActionsService.recipeShares.upsertRecipeShares({
        shares: recipeSharesWithNewAccessLevel.map((recipeShare) => ({
          recipientUserId: this.user.id,
          target: getRecipeShareTarget(getShareableRecipes(recipeShare)),
          accessLevel: recipeShare.accessLevel,
        })),
      });
    return !!saved;
  }

  private getSharedRecipesBeyondOpenedItem(recipeShares: RecipeShareSummary[]) {
    const { openedFromItem } = this;
    if (!openedFromItem) return [];

    return recipeShares
      .map(getShareableRecipes)
      .filter((target) => target.type !== openedFromItem.type);
  }

  private async confirmEnding(recipeShares: RecipeShareSummary[]) {
    if (!recipeShares.length) return true;

    return this.sharingAlertsService.confirmStopSharing(
      this.user,
      recipeShares.map(getShareableRecipes),
      this.getSharedRecipesBeyondOpenedItem(recipeShares).length
        ? this.openedFromTitle
        : undefined,
    );
  }

  private async confirmChangeForAllSharedRecipes(
    recipeShares: RecipeShareSummary[],
  ) {
    const sharedRecipesBeyondOpenedItem =
      this.getSharedRecipesBeyondOpenedItem(recipeShares);
    if (!sharedRecipesBeyondOpenedItem.length) return true;

    return this.sharingAlertsService.confirmChangeForAllSharedRecipes(
      this.user,
      sharedRecipesBeyondOpenedItem,
      this.openedFromTitle,
    );
  }

  async openProfile() {
    if (await this.canClose()) this.dismiss({ shouldOpenProfile: true });
  }

  async close() {
    if (await this.canClose()) this.dismiss();
  }

  private async canClose() {
    if (this.saving.busy()) return false;
    return (
      !this.hasChanges || this.sharingAlertsService.confirmDiscardChanges()
    );
  }

  private dismiss(data?: { shouldOpenProfile: boolean }) {
    this.modal?.dismiss(data, "closed");
  }
}
