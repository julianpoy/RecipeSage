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
import type { UserPublic } from "@recipesage/prisma";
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

import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";
import { CollaborationsService } from "../../services/collaborations.service";
import { ServerActionsService } from "../../services/server-actions.service";
import { ShareOptionsService } from "../../services/share-options.service";
import type { CollaborationReference } from "../../utils/CollaborationReference";
import type { RecipeShareAccess } from "../../utils/RecipeShareAccess";
import type { RecipeShareTarget } from "../../utils/RecipeShareTarget";
import { createBusyState } from "../../utils/createBusyState";
import { getRecipeShareTargetInput } from "../../utils/getRecipeShareTargetInput";

type AccessLevel = "viewer" | "editor" | "none";

const getAccessLevel = ({ canEdit }: RecipeShareAccess): AccessLevel =>
  canEdit ? "editor" : "viewer";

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
  private collaborationsService = inject(CollaborationsService);
  private serverActionsService = inject(ServerActionsService);
  private shareOptionsService = inject(ShareOptionsService);

  @Input({ required: true }) user!: UserPublic;
  @Input() initialRecipeShares: RecipeShareAccess[] = [];
  @Input() collaboration?: CollaborationReference;
  @Input() viewedTarget?: RecipeShareTarget;
  @Input() canOpenPerson = false;

  recipeShares: RecipeShareAccess[] = [];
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
      this.accessLevelById[recipeShare.id] = getAccessLevel(recipeShare);
    }
    if (this.collaboration) {
      this.accessLevelById[this.collaboration.id] = "editor";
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
        this.accessLevelById[recipeShare.id] !== getAccessLevel(recipeShare),
    );
  }

  private get isCollaborationEnding() {
    return (
      !!this.collaboration &&
      this.accessLevelById[this.collaboration.id] === "none"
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
      const updated = await this.collaborationsService.updateCollaborators(
        collaboration,
        { removeUserIds: [this.user.id] },
      );
      return !!updated;
    }

    const endedRecipeShares = changedRecipeShares.filter(
      ({ id }) => this.accessLevelById[id] === "none",
    );
    const keptRecipeShares = changedRecipeShares.filter(
      ({ id }) => this.accessLevelById[id] !== "none",
    );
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

    for (const recipeShare of keptRecipeShares) {
      const canEdit = this.accessLevelById[recipeShare.id] === "editor";
      const saved =
        await this.serverActionsService.recipeShares.saveRecipeShares({
          recipientUserIds: [this.user.id],
          targets: [getRecipeShareTargetInput(recipeShare.target)],
          canEdit,
        });
      if (!saved) return false;

      this.recipeShares = this.recipeShares.map((existing) =>
        existing === recipeShare ? { ...existing, canEdit } : existing,
      );
    }
    return true;
  }

  private getBroaderTargets(recipeShares: RecipeShareAccess[]) {
    const { viewedTarget } = this;
    if (!viewedTarget) return [];

    return recipeShares
      .map(({ target }) => target)
      .filter((target) => target.type !== viewedTarget.type);
  }

  private async confirmEnding(recipeShares: RecipeShareAccess[]) {
    if (!recipeShares.length) return true;

    return this.shareOptionsService.confirmStopSharing(
      this.user,
      recipeShares.map(({ target }) => target),
      this.getBroaderTargets(recipeShares).length
        ? this.viewedTitle
        : undefined,
    );
  }

  private async confirmBroaderChange(recipeShares: RecipeShareAccess[]) {
    const broaderTargets = this.getBroaderTargets(recipeShares);
    if (!broaderTargets.length) return true;

    return this.shareOptionsService.confirmBroaderChange(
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
    return !this.hasChanges || this.shareOptionsService.confirmDiscardChanges();
  }

  private dismiss(data?: { shouldOpenPerson: boolean }) {
    this.modal?.dismiss(data, "closed");
  }
}
