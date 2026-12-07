import { Component, inject, ChangeDetectionStrategy } from "@angular/core";
import {
  NavController,
  ModalController,
  ToastController,
  AlertController,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";

import { ServerActionsService } from "../../../services/server-actions.service";
import { RouteMap } from "../../../services/util.service";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { SelectUserComponent } from "../../../components/select-user/select-user.component";
import { createBusyState } from "../../../utils/createBusyState";
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonIcon,
  IonContent,
  IonLabel,
  IonNote,
  IonFooter,
  IonSpinner,
} from "@ionic/angular";
import { closeOutline, openOutline, sendOutline } from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "page-add-friend-modal",
  templateUrl: "add-friend-modal.page.html",
  styleUrls: ["add-friend-modal.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    SelectUserComponent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    IonLabel,
    IonNote,
    IonFooter,
    IonSpinner,
  ],
})
export class AddFriendModalPage {
  constructor() {
    addIcons({ closeOutline, openOutline, sendOutline });
  }

  private navCtrl = inject(NavController);
  private translate = inject(TranslateService);
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);
  private serverActionsService = inject(ServerActionsService);
  private modalCtrl = inject(ModalController);

  recipientId?: string;
  sendingFriendRequest = createBusyState();
  openingProfile = createBusyState();

  cancel() {
    this.modalCtrl.dismiss();
  }

  onSelectedUserChange(event: any) {
    this.recipientId = event ? event.id : null;
  }

  async profileDisabledError() {
    const header = await this.translate
      .get("pages.addFriendModal.profileDisabled.header")
      .toPromise();
    const message = await this.translate
      .get("pages.addFriendModal.profileDisabled.message")
      .toPromise();
    const okay = await this.translate.get("generic.okay").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: okay,
          handler: () => {
            this.navCtrl.navigateRoot(RouteMap.PeoplePage.getPath());
          },
        },
      ],
    });
    alert.present();
  }

  async send() {
    const recipientId = this.recipientId;
    if (!recipientId) return;
    if (this.openingProfile.busy()) return;

    const friendRequest = await this.sendingFriendRequest.run(async () => {
      const profiles =
        await this.serverActionsService.users.getUserProfilesById({
          ids: [recipientId],
        });

      const profile = profiles?.[0];
      if (!profile) return;
      if (!profile.enableProfile) {
        this.profileDisabledError();
        return;
      }

      return this.serverActionsService.users.createFriendship({
        friendId: recipientId,
      });
    });
    if (!friendRequest) return;

    const message = await this.translate
      .get("pages.addFriendModal.success")
      .toPromise();

    this.modalCtrl.dismiss();
    const tst = await this.toastCtrl.create({
      message,
      duration: 5000,
    });
    tst.present();
  }

  async open() {
    const recipientId = this.recipientId;
    if (!recipientId) return;
    if (this.sendingFriendRequest.busy()) return;

    const profiles = await this.openingProfile.run(() =>
      this.serverActionsService.users.getUserProfilesById({
        ids: [recipientId],
      }),
    );

    const profile = profiles?.[0];
    if (!profile) return;
    if (!profile.enableProfile) {
      this.profileDisabledError();
      return;
    }

    this.navCtrl.navigateForward(
      RouteMap.ProfilePage.getPath(`@${profile.handle}`),
    );
    this.modalCtrl.dismiss();
  }
}
