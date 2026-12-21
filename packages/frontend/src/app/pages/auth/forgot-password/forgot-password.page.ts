import { Component, inject, ChangeDetectionStrategy } from "@angular/core";
import { Router } from "@angular/router";
import {
  AlertController,
  NavController,
  IonHeader,
  IonToolbar,
  IonButtons,
  IonBackButton,
  IonTitle,
  IonContent,
  IonButton,
  IonSpinner,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";

import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { TextInputComponent } from "../../../components/forms/text-input/text-input.component";
import { ServerActionsService } from "../../../services/server-actions.service";
import { AuthType, RouteMap } from "../../../services/util.service";
import { createBusyState } from "../../../utils/createBusyState";

@Component({
  standalone: true,
  selector: "page-forgot-password",
  templateUrl: "forgot-password.page.html",
  styleUrls: ["forgot-password.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    TextInputComponent,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonTitle,
    IonContent,
    IonButton,
    IonSpinner,
  ],
})
export class ForgotPasswordPage {
  private translate = inject(TranslateService);
  private alertCtrl = inject(AlertController);
  private navCtrl = inject(NavController);
  private router = inject(Router);
  private serverActionsService = inject(ServerActionsService);

  defaultBackHref: string = RouteMap.AuthPage.getPath(AuthType.Login);

  email = "";
  sending = createBusyState();

  constructor() {
    const email = this.router.getCurrentNavigation()?.extras.state?.email;
    if (typeof email === "string") this.email = email;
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

  async send() {
    const email = this.email.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      await this.presentAlert("generic.error", "pages.auth.error.invalidEmail");
      return;
    }

    const response = await this.sending.run(() =>
      this.serverActionsService.users.forgotPassword(
        {
          email,
        },
        {
          404: () =>
            this.presentAlert(
              "generic.error",
              "pages.auth.error.incorrectEmail",
            ),
        },
      ),
    );
    if (!response) return;

    const alert = await this.presentAlert(
      "pages.auth.forgot.alert.header",
      "pages.auth.forgot.alert.message",
    );
    await alert.onDidDismiss();

    this.navCtrl.navigateRoot(RouteMap.AuthPage.getPath(AuthType.Login));
  }
}
