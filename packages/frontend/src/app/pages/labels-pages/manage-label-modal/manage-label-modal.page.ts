import {
  Component,
  Input,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import {
  NavController,
  ModalController,
  AlertController,
  ToastController,
} from "@ionic/angular";
import { UtilService, RouteMap } from "../../../services/util.service";
import { TranslateService } from "@ngx-translate/core";
import type { LabelSummary } from "@recipesage/prisma";
import { cleanLabelTitle } from "@recipesage/util/shared";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { ServerActionsService } from "../../../services/server-actions.service";
import { SharingService } from "../../../services/sharing/sharing.service";
import type { UserWithAccess } from "../../../utils/sharing/UserWithAccess";
import { createBusyState } from "../../../utils/createBusyState";
import { formatNameList } from "../../../utils/formatNameList";
import { isOnPublicProfile } from "../../../utils/sharing/isOnPublicProfile";
import { TextInputComponent } from "../../../components/forms/text-input/text-input.component";
import { AlertModalComponent } from "../../../components/alert-modal/alert-modal.component";
import { UsersWithAccessComponent } from "../../../components/sharing/users-with-access/users-with-access.component";
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonIcon,
  IonContent,
  IonItem,
  IonLabel,
  IonList,
  IonItemGroup,
  IonSpinner,
} from "@ionic/angular";
import {
  closeOutline,
  createOutline,
  folderOpenOutline,
  gitNetworkOutline,
  pricetagOutline,
  trashOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "page-manage-label-modal",
  templateUrl: "manage-label-modal.page.html",
  styleUrls: ["manage-label-modal.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    TextInputComponent,
    AlertModalComponent,
    UsersWithAccessComponent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    IonItem,
    IonLabel,
    IonList,
    IonItemGroup,
    IonSpinner,
  ],
})
export class ManageLabelModalPage {
  navCtrl = inject(NavController);
  translate = inject(TranslateService);
  toastCtrl = inject(ToastController);
  modalCtrl = inject(ModalController);
  alertCtrl = inject(AlertController);
  utilService = inject(UtilService);
  serverActionsService = inject(ServerActionsService);
  private sharingService = inject(SharingService);

  @Input({
    required: true,
  })
  label!: LabelSummary;

  createdAt?: string;

  isRenameModalOpen = false;
  renameInput = "";
  isMergeModalOpen = false;
  mergeInput = "";

  renaming = createBusyState();
  merging = createBusyState();
  deleting = createBusyState();
  deletingWithRecipes = createBusyState();

  constructor() {
    addIcons({
      closeOutline,
      createOutline,
      folderOpenOutline,
      gitNetworkOutline,
      pricetagOutline,
      trashOutline,
    });
    const utilService = this.utilService;

    setTimeout(() => {
      this.createdAt = utilService.formatDate(this.label.createdAt);
    });
  }

  async _rename(newTitle: string) {
    const header = await this.translate
      .get("pages.manageLabelModal.renameConflict.header")
      .toPromise();
    const message = await this.translate
      .get("pages.manageLabelModal.renameConflict.message")
      .toPromise();
    const invalidHeader = await this.translate
      .get("pages.manageLabelModal.renameInvalid.header")
      .toPromise();
    const invalidMessage = await this.translate
      .get("pages.manageLabelModal.renameInvalid.message")
      .toPromise();
    const okay = await this.translate.get("generic.okay").toPromise();

    const presentInvalidTitle = async () => {
      (
        await this.alertCtrl.create({
          header: invalidHeader,
          message: invalidMessage,
          buttons: [
            {
              text: okay,
              handler: () => {},
            },
          ],
        })
      ).present();
    };

    const cleanedTitle = cleanLabelTitle(newTitle);
    if (!cleanedTitle) {
      await presentInvalidTitle();
      return;
    }

    const response = await this.renaming.run(() =>
      this.serverActionsService.labels.updateLabel(
        {
          id: this.label.id,
          title: cleanedTitle,
        },
        {
          400: presentInvalidTitle,
          409: async () => {
            (
              await this.alertCtrl.create({
                header,
                message,
                buttons: [
                  {
                    text: okay,
                    handler: () => {},
                  },
                ],
              })
            ).present();
          },
        },
      ),
    );
    if (!response) return;

    this.label.title = cleanedTitle;
  }

  async view() {
    await this.modalCtrl.dismiss();

    this.navCtrl.navigateForward(
      RouteMap.HomePage.getPath("main", {
        selectedLabels: [this.label.title],
      }),
      {
        state: {
          showBack: true,
        },
      },
    );
  }

  private getUsersWithAccess(labelId: string) {
    return this.sharingService.getUsersWithAccess({
      type: "LABEL",
      id: labelId,
    });
  }

  private isOnlySharedThroughLabel(userWithAccess: UserWithAccess) {
    return userWithAccess.recipeShares.every(({ type }) => type === "LABEL");
  }

  private formatUserNames(usersWithAccess: UserWithAccess[]) {
    return formatNameList(
      usersWithAccess.map((userWithAccess) => userWithAccess.user.name),
      this.utilService.getCurrentLocale(),
    );
  }

  rename() {
    this.renameInput = this.label.title;
    this.isRenameModalOpen = true;
  }

  submitRename() {
    const title = this.renameInput;
    this.isRenameModalOpen = false;
    this._rename(title);
  }

  private async confirmDelete(
    header: string,
    message: string,
  ): Promise<boolean> {
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const del = await this.translate.get("generic.delete").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: cancel,
          role: "cancel",
          cssClass: "secondary",
        },
        {
          text: del,
          role: "destructive",
          cssClass: "alertDanger",
        },
      ],
    });
    await alert.present();

    const { role } = await alert.onDidDismiss();
    return role === "destructive";
  }

  async delete() {
    const usersWithAccess = await this.deleting.run(() =>
      this.getUsersWithAccess(this.label.id),
    );
    if (!usersWithAccess) return;
    if (!(await this.confirmDeleteLabel(usersWithAccess))) return;

    const response = await this.deleting.run(() =>
      this.serverActionsService.labels.deleteLabel({
        id: this.label.id,
      }),
    );
    if (response) this.modalCtrl.dismiss();
  }

  async deleteWithRecipes() {
    const usersWithAccess = await this.deletingWithRecipes.run(() =>
      this.getUsersWithAccess(this.label.id),
    );
    if (!usersWithAccess) return;
    if (!(await this.confirmDeleteLabelWithRecipes(usersWithAccess))) return;

    const response = await this.deletingWithRecipes.run(() =>
      this.serverActionsService.labels.deleteLabel({
        id: this.label.id,
        includeAttachedRecipes: true,
      }),
    );
    if (response) this.modalCtrl.dismiss();
  }

  private async confirmDeleteLabel(usersWithAccess: UserWithAccess[]) {
    const names = this.formatUserNames(
      usersWithAccess.filter((userWithAccess) =>
        this.isOnlySharedThroughLabel(userWithAccess),
      ),
    );
    const header = await this.translate
      .get("pages.manageLabelModal.delete.header", { name: this.label.title })
      .toPromise();
    const message = names
      ? await this.translate
          .get("pages.manageLabelModal.delete.messageShared", { names })
          .toPromise()
      : await this.translate
          .get("pages.manageLabelModal.delete.message")
          .toPromise();
    return this.confirmDelete(header, message);
  }

  private async confirmDeleteLabelWithRecipes(
    usersWithAccess: UserWithAccess[],
  ) {
    const names = this.formatUserNames(usersWithAccess);
    const header = await this.translate
      .get("pages.manageLabelModal.deleteWithRecipes.header", {
        name: this.label.title,
      })
      .toPromise();
    const message = names
      ? await this.translate
          .get("pages.manageLabelModal.deleteWithRecipes.messageShared", {
            name: this.label.title,
            names,
          })
          .toPromise()
      : await this.translate
          .get("pages.manageLabelModal.deleteWithRecipes.message", {
            name: this.label.title,
          })
          .toPromise();
    return this.confirmDelete(header, message);
  }

  private async confirmMerge(targetLabel: LabelSummary): Promise<boolean> {
    const { users } = this.serverActionsService;
    const [sourceUsers, targetUsers, me, profileItems] = await Promise.all([
      this.getUsersWithAccess(this.label.id),
      this.getUsersWithAccess(targetLabel.id),
      users.getMe(),
      users.getPublicUserProfileItems({ userId: this.label.userId }),
    ]);
    if (!sourceUsers || !targetUsers || !me || !profileItems) return false;

    const sourceUserIds = new Set(
      sourceUsers.map((userWithAccess) => userWithAccess.user.id),
    );
    const targetUserIds = new Set(
      targetUsers.map((userWithAccess) => userWithAccess.user.id),
    );
    const sourceEditorUserIds = new Set(
      sourceUsers
        .filter((userWithAccess) => userWithAccess.canEdit)
        .map((userWithAccess) => userWithAccess.user.id),
    );
    const gainingNames = this.formatUserNames(
      targetUsers.filter(
        (userWithAccess) =>
          !sourceUserIds.has(userWithAccess.user.id) ||
          (userWithAccess.canEdit &&
            !sourceEditorUserIds.has(userWithAccess.user.id)),
      ),
    );
    const targetEditorUserIds = new Set(
      targetUsers
        .filter((userWithAccess) => userWithAccess.canEdit)
        .map((userWithAccess) => userWithAccess.user.id),
    );
    const losingNames = this.formatUserNames(
      sourceUsers.filter(
        (userWithAccess) =>
          !targetUserIds.has(userWithAccess.user.id) ||
          (userWithAccess.canEdit &&
            !targetEditorUserIds.has(userWithAccess.user.id)),
      ),
    );
    const isAddedToPublicProfile =
      me.enableProfile &&
      isOnPublicProfile(profileItems, { labelIds: [targetLabel.id] }) &&
      !isOnPublicProfile(profileItems, { labelIds: [this.label.id] });
    if (!gainingNames && !losingNames && !isAddedToPublicProfile) return true;

    const titles = {
      sourceTitle: this.label.title,
      targetTitle: targetLabel.title,
    };
    const header = await this.translate
      .get("pages.manageLabelModal.confirmMerge.header", titles)
      .toPromise();
    const subHeader = isAddedToPublicProfile
      ? await this.translate
          .get("pages.manageLabelModal.confirmMerge.publicProfile", titles)
          .toPromise()
      : undefined;
    const message = await this.getConfirmMergeMessage({
      ...titles,
      gainingNames,
      losingNames,
    });
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const confirm = await this.translate
      .get("pages.manageLabelModal.confirmMerge.confirm")
      .toPromise();

    const alert = await this.alertCtrl.create({
      header,
      subHeader,
      message,
      buttons: [
        {
          text: cancel,
          role: "cancel",
        },
        {
          text: confirm,
          role: "confirm",
        },
      ],
    });
    await alert.present();

    const { role } = await alert.onDidDismiss();
    return role === "confirm";
  }

  private getConfirmMergeMessage(params: {
    sourceTitle: string;
    targetTitle: string;
    gainingNames: string;
    losingNames: string;
  }): Promise<string> | undefined {
    if (params.gainingNames && params.losingNames) {
      return this.translate
        .get("pages.manageLabelModal.confirmMerge.messageGainAndLoss", params)
        .toPromise();
    }
    if (params.gainingNames) {
      return this.translate
        .get("pages.manageLabelModal.confirmMerge.messageGain", params)
        .toPromise();
    }
    if (params.losingNames) {
      return this.translate
        .get("pages.manageLabelModal.confirmMerge.messageLoss", params)
        .toPromise();
    }
    return undefined;
  }

  async _merge(targetTitle: string) {
    const mergedIntoLabel = await this.merging.run(async () => {
      const targetLabel =
        await this.serverActionsService.labels.getLabelByTitle(
          {
            title: targetTitle,
          },
          {
            404: async () => {
              const header = await this.translate
                .get("pages.manageLabelModal.notFound.header")
                .toPromise();
              const subHeader = await this.translate
                .get("pages.manageLabelModal.notFound.subHeader", {
                  name: targetTitle,
                })
                .toPromise();
              const message = await this.translate
                .get("pages.manageLabelModal.notFound.message")
                .toPromise();
              const okay = await this.translate.get("generic.okay").toPromise();

              const notFoundAlert = await this.alertCtrl.create({
                header,
                subHeader,
                message,
                buttons: [
                  {
                    text: okay,
                    role: "cancel",
                  },
                ],
              });

              await notFoundAlert.present();
            },
          },
        );
      if (!targetLabel) return;

      if (targetLabel.id === this.label.id) {
        const header = await this.translate
          .get("pages.manageLabelModal.selfMerge.header")
          .toPromise();
        const subHeader = await this.translate
          .get("pages.manageLabelModal.selfMerge.subHeader", {
            name: targetTitle,
          })
          .toPromise();
        const okay = await this.translate.get("generic.okay").toPromise();

        const sameIdAlert = await this.alertCtrl.create({
          header,
          subHeader,
          buttons: [
            {
              text: okay,
              role: "cancel",
            },
          ],
        });

        await sameIdAlert.present();

        return;
      }

      if (!(await this.confirmMerge(targetLabel))) return;

      const mergeResponse = await this.serverActionsService.labels.mergeLabels({
        sourceId: this.label.id,
        targetId: targetLabel.id,
      });
      if (!mergeResponse) return;

      return targetLabel;
    });
    if (!mergedIntoLabel) return;

    const header = await this.translate
      .get("pages.manageLabelModal.mergeComplete.header")
      .toPromise();
    const subHeader = await this.translate
      .get("pages.manageLabelModal.mergeComplete.subHeader", {
        sourceTitle: this.label.title,
        targetTitle: mergedIntoLabel.title,
      })
      .toPromise();
    const message = await this.translate
      .get("pages.manageLabelModal.mergeComplete.message", {
        sourceTitle: this.label.title,
        targetTitle: mergedIntoLabel.title,
      })
      .toPromise();
    const okay = await this.translate.get("generic.okay").toPromise();

    const mergeCompleteAlert = await this.alertCtrl.create({
      header,
      subHeader,
      message,
      buttons: [
        {
          text: okay,
          role: "cancel",
        },
      ],
    });

    await mergeCompleteAlert.present();

    this.modalCtrl.dismiss();
  }

  merge() {
    this.mergeInput = "";
    this.isMergeModalOpen = true;
  }

  submitMerge() {
    const title = this.mergeInput;
    this.isMergeModalOpen = false;
    this._merge(title);
  }

  cancel() {
    this.modalCtrl.dismiss();
  }
}
