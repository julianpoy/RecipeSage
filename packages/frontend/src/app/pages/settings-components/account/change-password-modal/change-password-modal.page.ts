import {
  Component,
  Input,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import {
  AlertController,
  ModalController,
  NavController,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonCheckbox,
  IonIcon,
  IonContent,
  IonSpinner,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import { addIcons } from "ionicons";
import { closeOutline, eyeOutline, eyeOffOutline } from "ionicons/icons";

import { SHARED_UI_IMPORTS } from "../../../../providers/shared-ui.provider";
import { TextInputComponent } from "../../../../components/forms/text-input/text-input.component";
import { ServerActionsService } from "../../../../services/server-actions.service";
import { RouteMap } from "../../../../services/util.service";
import { createBusyState } from "../../../../utils/createBusyState";

@Component({
  standalone: true,
  selector: "page-change-password-modal",
  templateUrl: "change-password-modal.page.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    TextInputComponent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonCheckbox,
    IonIcon,
    IonContent,
    IonSpinner,
  ],
})
export class ChangePasswordModalPage {
  private translate = inject(TranslateService);
  private alertCtrl = inject(AlertController);
  private modalCtrl = inject(ModalController);
  private navCtrl = inject(NavController);
  private serverActionsService = inject(ServerActionsService);

  @Input({ required: true }) currentEmail!: string;
  @Input({ required: true }) hasPassword!: boolean;
  @Input({ required: true }) currentPasswordRequired!: boolean;

  currentPassword = "";
  password = "";
  confirmPassword = "";
  disconnectApps = false;
  saving = createBusyState();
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

  async save() {
    if (this.password.length < 6) {
      await this.presentAlert("generic.error", "pages.account.passwordLength");
      return;
    }

    if (this.password !== this.confirmPassword) {
      await this.presentAlert("generic.error", "pages.account.passwordMatch");
      return;
    }

    const response = await this.saving.run(() =>
      this.serverActionsService.users.updateUser(
        {
          password: this.password,
          currentPassword: this.currentPasswordRequired
            ? this.currentPassword
            : undefined,
          disconnectApps: this.disconnectApps,
        },
        {
          403: () =>
            this.presentAlert(
              "generic.error",
              "pages.account.currentPasswordIncorrect",
            ),
        },
      ),
    );
    if (!response) return;

    this.modalCtrl.dismiss({ saved: true });
  }

  async forgotPassword() {
    await this.modalCtrl.dismiss();
    await this.navCtrl.navigateForward(RouteMap.ForgotPasswordPage.getPath(), {
      state: {
        email: this.currentEmail,
      },
    });
  }
}
