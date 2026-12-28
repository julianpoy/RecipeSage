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
import type { CollaborationReference } from "../../../utils/sharing/CollaborationReference";
import type { RecipeShareTarget } from "../../../utils/sharing/RecipeShareTarget";
import { createBusyState } from "../../../utils/createBusyState";
import { getRecipeShareTarget } from "../../../utils/sharing/getRecipeShareTarget";
import { getRecipeShareTargetInput } from "../../../utils/sharing/getRecipeShareTargetInput";

type AccessLevel = RecipeShareSummary["accessLevel"] | "NONE";

@Component({
  standalone: true,
  selector: "share-access-modal",
  templateUrl: "share-access-modal.component.html",
  styleUrls: ["share-access-modal.component.scss"],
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
export class ShareAccessModalComponent implements OnInit {
  private modalCtrl = inject(ModalController);
  private sharingService = inject(SharingService);
  private serverActionsService = inject(ServerActionsService);
  private sharingAlertsService = inject(SharingAlertsService);

  @Input({ required: true }) user!: UserPublic;
  @Input() initialRecipeShares: RecipeShareSummary[] = [];
  @Input() collaboration?: CollaborationReference;
  @Input() viewedTarget?: RecipeShareTarget;
  @Input() canOpenPerson = false;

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
    if (this.collaboration) {
      this.accessLevelById[this.collaboration.id] = "EDITOR";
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

  get viewedTitle() {
    return this.viewedTarget && this.viewedTarget.type !== "ALL_RECIPES"
      ? this.viewedTarget.title
      : "";
  }

  private get changedRecipeShares() {
    return this.recipeShares.filter(
      (recipeShare) =>
        this.accessLevelById[recipeShare.id] !== recipeShare.accessLevel,
    );
  }

  private get isCollaborationEnding() {
    return (
      !!this.collaboration &&
      this.accessLevelById[this.collaboration.id] === "NONE"
    );
  }

  get hasChanges() {
    return this.changedRecipeShares.length > 0 || this.isCollaborationEnding;
  }

  onAccessLevelChange(id: string, event: RadioGroupCustomEvent<AccessLevel>) {
    this.accessLevelById[id] = event.detail.value;
  }

  async save() {
    const isSaved = await this.saving.run(() => this.saveChanges());
    if (isSaved) this.dismiss();
  }

  private async saveChanges(): Promise<boolean> {
    const { collaboration, changedRecipeShares } = this;
    if (collaboration && this.isCollaborationEnding) {
      const updated = await this.sharingService.updateCollaborators(
        collaboration,
        { removeUserIds: [this.user.id] },
      );
      return !!updated;
    }

    const endedRecipeShares = changedRecipeShares.filter(
      ({ id }) => this.accessLevelById[id] === "NONE",
    );
    const keptRecipeShares = changedRecipeShares.flatMap((recipeShare) => {
      const accessLevel = this.accessLevelById[recipeShare.id];
      return accessLevel === "NONE" ? [] : { ...recipeShare, accessLevel };
    });
    const isConfirmed =
      (await this.confirmEnding(endedRecipeShares)) &&
      (await this.confirmBroaderChange(keptRecipeShares));
    if (!isConfirmed) return false;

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

    if (!keptRecipeShares.length) return true;

    const saved =
      await this.serverActionsService.recipeShares.upsertRecipeShares({
        shares: keptRecipeShares.map((recipeShare) => ({
          recipientUserId: this.user.id,
          target: getRecipeShareTargetInput(getRecipeShareTarget(recipeShare)),
          accessLevel: recipeShare.accessLevel,
        })),
      });
    return !!saved;
  }

  private getBroaderTargets(recipeShares: RecipeShareSummary[]) {
    const { viewedTarget } = this;
    if (!viewedTarget) return [];

    return recipeShares
      .map(getRecipeShareTarget)
      .filter((target) => target.type !== viewedTarget.type);
  }

  private async confirmEnding(recipeShares: RecipeShareSummary[]) {
    if (!recipeShares.length) return true;

    return this.sharingAlertsService.confirmStopSharing(
      this.user,
      recipeShares.map(getRecipeShareTarget),
      this.getBroaderTargets(recipeShares).length
        ? this.viewedTitle
        : undefined,
    );
  }

  private async confirmBroaderChange(recipeShares: RecipeShareSummary[]) {
    const broaderTargets = this.getBroaderTargets(recipeShares);
    if (!broaderTargets.length) return true;

    return this.sharingAlertsService.confirmBroaderChange(
      this.user,
      broaderTargets,
      this.viewedTitle,
    );
  }

  async openPerson() {
    if (await this.canClose()) this.dismiss({ shouldOpenPerson: true });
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

  private dismiss(data?: { shouldOpenPerson: boolean }) {
    this.modal?.dismiss(data, "closed");
  }
}
