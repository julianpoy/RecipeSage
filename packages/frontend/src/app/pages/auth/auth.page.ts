import {
  Component,
  Input,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import {
  NavController,
  AlertController,
  ModalController,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";

import { IS_SELFHOST } from "../../../environments/environment";

import { AuthSessionService } from "../../services/auth-session.service";
import { RouteMap, AuthType } from "../../services/util.service";
import { ServerActionsService } from "../../services/server-actions.service";
import { appIdbStorageManager } from "../../utils/appIdbStorageManager";
import type { SessionDTO } from "@recipesage/prisma";
import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";
import { createBusyState } from "../../utils/createBusyState";
import { SignInWithGoogleComponent } from "../../components/sign-in-with-google/sign-in-with-google.component";
import { SignInWithAppleComponent } from "../../components/sign-in-with-apple/sign-in-with-apple.component";
import { LogoIconComponent } from "../../components/logo-icon/logo-icon.component";
import { TosClickwrapAgreementComponent } from "../../components/tos-clickwrap-agreement/tos-clickwrap-agreement.component";
import { ConfirmExistingPasswordModalPage } from "./confirm-existing-password-modal/confirm-existing-password-modal.page";
import { TextInputComponent } from "../../components/forms/text-input/text-input.component";
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonButton,
  IonIcon,
  IonMenuButton,
  IonBackButton,
  IonTitle,
  IonContent,
  IonList,
  IonSpinner,
} from "@ionic/angular";
import { closeOutline, eyeOutline, eyeOffOutline } from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "page-auth",
  templateUrl: "auth.page.html",
  styleUrls: ["auth.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    SignInWithGoogleComponent,
    SignInWithAppleComponent,
    LogoIconComponent,
    TosClickwrapAgreementComponent,
    TextInputComponent,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonButton,
    IonIcon,
    IonMenuButton,
    IonBackButton,
    IonTitle,
    IonContent,
    IonList,
    IonSpinner,
  ],
})
export class AuthPage {
  private translate = inject(TranslateService);
  private modalCtrl = inject(ModalController);
  private navCtrl = inject(NavController);
  private authSessionService = inject(AuthSessionService);
  private alertCtrl = inject(AlertController);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private serverActionsService = inject(ServerActionsService);

  @Input() startWithRegister?: boolean;

  showLogin = false;
  redirect?: string;

  isSelfHost = IS_SELFHOST;

  name = "";
  email = "";
  password = "";
  confirmPassword = "";

  isInModal = false;

  showBack = false;
  defaultBackHref: string = RouteMap.GetStartedPage.getPath();

  revealPassword = false;
  loggingIn = createBusyState();

  constructor() {
    addIcons({ closeOutline, eyeOutline, eyeOffOutline });

    if (this.router.getCurrentNavigation()?.extras.state?.showBack) {
      this.showBack = true;
    }

    if (this.route.snapshot.paramMap.get("authType") === AuthType.Register) {
      this.showLogin = false;
    } else {
      this.showLogin = true;
    }

    this.redirect =
      this.route.snapshot.queryParamMap.get("redirect") || undefined;
  }

  ionViewWillEnter() {
    if (typeof this.startWithRegister === "boolean")
      this.showLogin = !this.startWithRegister;
  }

  ionViewDidEnter() {
    this.modalCtrl.getTop().then((topModal) => {
      this.isInModal = !!topModal;
    });
  }

  async toggleLogin() {
    this.showLogin = !this.showLogin;
  }

  async presentAlert(headerI18n: string, messageI18n: string) {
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
  }

  async auth() {
    if (this.loggingIn.busy()) return;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!this.showLogin && !emailRegex.test(this.email)) {
      this.presentAlert("generic.error", "pages.auth.error.invalidEmail");
      return;
    }
    if (!this.showLogin && this.name.length < 1) {
      this.presentAlert("generic.error", "pages.auth.error.noName");
      return;
    }
    if (this.password.length === 0) {
      this.presentAlert("generic.error", "pages.auth.error.noPassword");
      return;
    }
    if (!this.showLogin && this.password.length < 6) {
      this.presentAlert("generic.error", "pages.auth.error.passwordLength");
      return;
    }
    if (this.email.length === 0) {
      this.presentAlert("generic.error", "pages.auth.error.noEmail");
      return;
    }
    if (!this.showLogin && this.password !== this.confirmPassword) {
      this.presentAlert("generic.error", "pages.auth.error.passwordMatch");
      return;
    }

    const response = await this.loggingIn.run(() =>
      this.showLogin
        ? this.serverActionsService.users.login(
            {
              email: this.email,
              password: this.password,
            },
            {
              403: () =>
                this.presentAlert(
                  "generic.error",
                  "pages.auth.error.incorrectPassword",
                ),
              404: () =>
                this.presentAlert(
                  "generic.error",
                  "pages.auth.error.incorrectEmail",
                ),
              409: () =>
                this.presentAlert(
                  "generic.error",
                  "pages.auth.error.ssoAccount",
                ),
            },
          )
        : this.serverActionsService.users.register(
            {
              name: this.name,
              email: this.email,
              password: this.password,
            },
            {
              400: () =>
                this.presentAlert(
                  "generic.error",
                  "pages.auth.error.invalidEmailPassword",
                ),
              403: () =>
                this.presentAlert(
                  "generic.error",
                  "pages.auth.error.registrationDisabled",
                ),
              409: () =>
                this.presentAlert(
                  "generic.error",
                  "pages.auth.error.emailTaken",
                ),
            },
          ),
    );
    if (!response) return;

    await this.authSessionService.startSession(response);

    await this.finishAuth(response.isNewUser);
  }

  private async finishAuth(isNewUser?: boolean) {
    if (isNewUser && !this.isSelfHost && !this.isInModal) {
      this.navCtrl.navigateRoot(RouteMap.WelcomeFlowPage.getPath());
      return;
    }

    this.close();
  }

  onSsoAccountNotFound() {
    this.presentAlert("generic.error", "pages.auth.error.incorrectEmail");
  }

  signInWithGoogleComplete(session: SessionDTO) {
    return this.completeSsoSignIn(session);
  }

  signInWithAppleComplete(session: SessionDTO) {
    return this.completeSsoSignIn(session);
  }

  private async confirmExistingPassword(
    token: string,
    email: string,
  ): Promise<SessionDTO | undefined> {
    const modal = await this.modalCtrl.create({
      component: ConfirmExistingPasswordModalPage,
      componentProps: {
        token,
        email,
      },
      backdropDismiss: false,
    });
    await modal.present();

    const { data } = await modal.onDidDismiss<{ session: SessionDTO }>();
    return data?.session;
  }

  private async completeSsoSignIn(ssoSession: SessionDTO) {
    const session = ssoSession.passwordConfirmationToken
      ? await this.confirmExistingPassword(
          ssoSession.passwordConfirmationToken,
          ssoSession.email,
        )
      : ssoSession;
    if (!session) return;

    await this.authSessionService.startSession(session);

    await this.finishAuth(session.isNewUser);
  }

  async forgotPassword() {
    await this.navCtrl.navigateForward(RouteMap.ForgotPasswordPage.getPath(), {
      state: {
        email: this.email,
      },
    });

    const isInModal = await this.modalCtrl.getTop();
    if (isInModal) await this.modalCtrl.dismiss();
  }

  showLegal(e: Event) {
    e.preventDefault();
    this.navCtrl.navigateForward(RouteMap.LegalPage.getPath());
  }

  async close() {
    const isInModal = await this.modalCtrl.getTop();
    if (isInModal) {
      await this.modalCtrl.dismiss();
    } else {
      this.navCtrl.navigateRoot(
        this.redirect || RouteMap.HomePage.getPath("main"),
      );
    }
  }

  async logout() {
    localStorage.removeItem("token");
    await appIdbStorageManager.deleteAllData();

    this.navCtrl.navigateRoot(RouteMap.AuthPage.getPath(AuthType.Login));

    this.modalCtrl.dismiss();
  }
}
