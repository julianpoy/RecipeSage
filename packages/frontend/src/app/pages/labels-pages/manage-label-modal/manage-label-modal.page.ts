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
import { ShareWithFriendsModalPage } from "../../social/share-with-friends-modal/share-with-friends-modal.page";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { ServerActionsService } from "../../../services/server-actions.service";
import { createBusyState } from "../../../utils/createBusyState";
import { TextInputComponent } from "../../../components/forms/text-input/text-input.component";
import { AlertModalComponent } from "../../../components/alert-modal/alert-modal.component";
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
  shareSocialOutline,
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
      shareSocialOutline,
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

  async share() {
    const modal = await this.modalCtrl.create({
      component: ShareWithFriendsModalPage,
      componentProps: {
        target: { type: "LABEL", labelId: this.label.id },
        title: this.label.title,
      },
    });
    modal.present();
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

  async _delete() {
    const response = await this.deleting.run(() =>
      this.serverActionsService.labels.deleteLabel({
        id: this.label.id,
      }),
    );
    if (!response) return;

    this.modalCtrl.dismiss();
  }

  async _deleteWithRecipes() {
    const response = await this.deletingWithRecipes.run(() =>
      this.serverActionsService.labels.deleteLabel({
        id: this.label.id,
        includeAttachedRecipes: true,
      }),
    );
    if (!response) return;

    this.modalCtrl.dismiss();
  }

  async delete() {
    const header = await this.translate
      .get("pages.manageLabelModal.delete.header", { name: this.label.title })
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const del = await this.translate.get("generic.delete").toPromise();

    const deletePrompt = await this.alertCtrl.create({
      header,
      buttons: [
        {
          text: cancel,
          role: "cancel",
          cssClass: "secondary",
        },
        {
          text: del,
          cssClass: "alertDanger",
          handler: () => {
            this._delete();
          },
        },
      ],
    });

    await deletePrompt.present();
  }

  async deleteWithRecipes() {
    const header = await this.translate
      .get("pages.manageLabelModal.deleteWithRecipes.header", {
        name: this.label.title,
      })
      .toPromise();
    const message = await this.translate
      .get("pages.manageLabelModal.deleteWithRecipes.message", {
        name: this.label.title,
      })
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const del = await this.translate.get("generic.delete").toPromise();

    const deletePrompt = await this.alertCtrl.create({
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
          cssClass: "alertDanger",
          handler: () => {
            this._deleteWithRecipes();
          },
        },
      ],
    });

    await deletePrompt.present();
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
