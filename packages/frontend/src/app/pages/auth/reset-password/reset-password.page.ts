import { Component, inject, ChangeDetectionStrategy } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { Meta } from "@angular/platform-browser";
import { ActivatedRoute } from "@angular/router";
import {
  AlertController,
  ModalController,
  NavController,
  IonHeader,
  IonToolbar,
  IonButtons,
  IonBackButton,
  IonTitle,
  IonContent,
  IonButton,
  IonCheckbox,
  IonIcon,
  IonSpinner,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import { addIcons } from "ionicons";
import { eyeOutline, eyeOffOutline } from "ionicons/icons";

import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { TextInputComponent } from "../../../components/forms/text-input/text-input.component";
import { AuthSessionService } from "../../../services/auth-session.service";
import { ServerActionsService } from "../../../services/server-actions.service";
import { AuthType, RouteMap } from "../../../services/util.service";
import { createBusyState } from "../../../utils/createBusyState";

@Component({
  standalone: true,
  selector: "page-reset-password",
  templateUrl: "reset-password.page.html",
  styleUrls: ["reset-password.page.scss"],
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
    IonCheckbox,
    IonIcon,
    IonSpinner,
  ],
})
export class ResetPasswordPage {
  private translate = inject(TranslateService);
  private alertCtrl = inject(AlertController);
  private modalCtrl = inject(ModalController);
  private navCtrl = inject(NavController);
  private route = inject(ActivatedRoute);
  private meta = inject(Meta);
  private serverActionsService = inject(ServerActionsService);
  private authSessionService = inject(AuthSessionService);

  defaultBackHref: string = RouteMap.AuthPage.getPath(AuthType.Login);

  private token: string | null = null;

  linkInvalid = false;
  password = "";
  confirmPassword = "";
  revealPassword = false;
  disconnectApps = false;
  saving = createBusyState();

  constructor() {
    addIcons({ eyeOutline, eyeOffOutline });

    this.route.queryParamMap
      .pipe(takeUntilDestroyed())
      .subscribe((queryParamMap) => {
        this.token = queryParamMap.get("token");
        this.linkInvalid = !this.token;
        this.password = "";
        this.confirmPassword = "";
      });
  }

  ionViewWillEnter() {
    this.meta.updateTag({ name: "referrer", content: "no-referrer" });
  }

  async ionViewDidEnter() {
    const topModal = await this.modalCtrl.getTop();
    if (topModal) await topModal.dismiss();
  }

  ionViewWillLeave() {
    this.meta.removeTag('name="referrer"');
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

  async save() {
    const token = this.token;
    if (!token) return;

    if (this.password.length < 6) {
      await this.presentAlert(
        "generic.error",
        "pages.auth.error.passwordLength",
      );
      return;
    }

    if (this.password !== this.confirmPassword) {
      await this.presentAlert(
        "generic.error",
        "pages.auth.error.passwordMatch",
      );
      return;
    }

    const response = await this.saving.run(() =>
      this.serverActionsService.users.resetPassword(
        {
          token,
          password: this.password,
          disconnectApps: this.disconnectApps,
        },
        {
          403: () => {
            this.linkInvalid = true;
          },
        },
      ),
    );
    if (!response) return;

    await this.authSessionService.startSession(response);

    const alert = await this.presentAlert(
      "pages.account.passwordUpdated.header",
      "pages.resetPassword.success.message",
    );
    await alert.onDidDismiss();

    this.navCtrl.navigateRoot(RouteMap.HomePage.getPath("main"));
  }

  requestNewLink() {
    this.navCtrl.navigateRoot(RouteMap.ForgotPasswordPage.getPath());
  }
}
