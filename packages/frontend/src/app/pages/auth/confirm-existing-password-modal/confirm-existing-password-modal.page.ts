import {
  Component,
  Input,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import {
  AlertController,
  ModalController,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonIcon,
  IonContent,
  IonSpinner,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import { addIcons } from "ionicons";
import { closeOutline, eyeOutline, eyeOffOutline } from "ionicons/icons";

import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { TextInputComponent } from "../../../components/forms/text-input/text-input.component";
import { ServerActionsService } from "../../../services/server-actions.service";
import { createBusyState } from "../../../utils/createBusyState";

@Component({
  standalone: true,
  selector: "page-confirm-existing-password-modal",
  templateUrl: "confirm-existing-password-modal.page.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    TextInputComponent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    IonSpinner,
  ],
})
export class ConfirmExistingPasswordModalPage {
  private translate = inject(TranslateService);
  private alertCtrl = inject(AlertController);
  private modalCtrl = inject(ModalController);
  private serverActionsService = inject(ServerActionsService);

  @Input({ required: true }) token!: string;
  @Input({ required: true }) email!: string;

  password = "";
  confirming = createBusyState();
  removing = createBusyState();
  revealPassword = false;

  constructor() {
    addIcons({ closeOutline, eyeOutline, eyeOffOutline });
  }

  private async presentAlert(headerI18n: string, messageI18n: string) {
    const header = await this.translate.get(headerI18n).toPromise();
    const message = await this.translate.get(messageI18n).toPromise();
    const okay = await this.translate.get("generic.okay").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: okay,
        },
      ],
    });

    await alert.present();

    return alert;
  }

  cancel() {
    this.modalCtrl.dismiss();
  }

  private async onSignInExpired() {
    const alert = await this.presentAlert(
      "generic.error",
      "pages.confirmExistingPassword.expired",
    );
    await alert.onDidDismiss();

    this.modalCtrl.dismiss();
  }

  async confirm() {
    if (this.removing.busy()) return;

    if (this.password.length === 0) {
      await this.presentAlert("generic.error", "pages.auth.error.noPassword");
      return;
    }

    const session = await this.confirming.run(() =>
      this.serverActionsService.users.confirmExistingPassword(
        {
          token: this.token,
          password: this.password,
        },
        {
          403: () =>
            this.presentAlert(
              "generic.error",
              "pages.auth.error.incorrectPassword",
            ),
          404: () => this.onSignInExpired(),
        },
      ),
    );
    if (!session) return;

    this.modalCtrl.dismiss({ session });
  }

  async remove() {
    const header = await this.translate
      .get("pages.confirmExistingPassword.remove.header")
      .toPromise();
    const message = await this.translate
      .get("pages.confirmExistingPassword.remove.message")
      .toPromise();
    const confirm = await this.translate
      .get("pages.confirmExistingPassword.remove.confirm")
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: cancel,
          role: "cancel",
        },
        {
          text: confirm,
          role: "destructive",
          cssClass: "alertDanger",
        },
      ],
    });
    await alert.present();

    const { role } = await alert.onDidDismiss();
    if (role !== "destructive") return;

    const session = await this.removing.run(() =>
      this.serverActionsService.users.removeExistingPassword(
        {
          token: this.token,
        },
        {
          404: () => this.onSignInExpired(),
        },
      ),
    );
    if (!session) return;

    this.modalCtrl.dismiss({ session });
  }
}
