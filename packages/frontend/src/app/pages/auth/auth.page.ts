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

import { EventName, EventService } from "../../services/event.service";
import { MessagingService } from "../../services/messaging.service";
import { RouteMap, AuthType } from "../../services/util.service";
import { ServerActionsService } from "../../services/server-actions.service";
import { appIdbStorageManager } from "../../utils/appIdbStorageManager";
import type { SessionDTO } from "@recipesage/prisma";
import { SwCommunicationService } from "../../services/sw-communication.service";
import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";
import { createBusyState } from "../../utils/createBusyState";
import { SignInWithGoogleComponent } from "../../components/sign-in-with-google/sign-in-with-google.component";
import { SignInWithAppleComponent } from "../../components/sign-in-with-apple/sign-in-with-apple.component";
import { LogoIconComponent } from "../../components/logo-icon/logo-icon.component";
import { TosClickwrapAgreementComponent } from "../../components/tos-clickwrap-agreement/tos-clickwrap-agreement.component";
import { WebsocketService } from "../../services/websocket.service";
import { LastRouteService } from "../../services/last-route.service";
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
  private events = inject(EventService);
  private translate = inject(TranslateService);
  private modalCtrl = inject(ModalController);
  private navCtrl = inject(NavController);
  private messagingService = inject(MessagingService);
  private swCommunicationService = inject(SwCommunicationService);
  private websocketService = inject(WebsocketService);
  private lastRouteService = inject(LastRouteService);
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
  sendingPasswordReset = createBusyState();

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

    localStorage.setItem("token", response.token);
    const lastUserId = await appIdbStorageManager.getLastSessionUserId();
    if (lastUserId !== response.userId) {
      await appIdbStorageManager.deleteAllData();
      this.lastRouteService.clear();
    }
    await appIdbStorageManager.setSession(response);
    this.swCommunicationService.triggerFullCacheSync();

    this.websocketService.triggerReconnect();

    if (
      "Notification" in window &&
      (Notification as any).permission === "granted"
    ) {
      this.messagingService.requestNotifications();
    }

    await this.finishAuth(response.isNewUser);
  }

  private async finishAuth(isNewUser?: boolean) {
    this.events.publish(EventName.Auth);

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

  private async completeSsoSignIn(session: SessionDTO) {
    localStorage.setItem("token", session.token);
    const lastUserId = await appIdbStorageManager.getLastSessionUserId();
    if (lastUserId !== session.userId) {
      await appIdbStorageManager.deleteAllData();
      this.lastRouteService.clear();
    }
    await appIdbStorageManager.setSession(session);
    this.swCommunicationService.triggerFullCacheSync();

    this.websocketService.triggerReconnect();

    if (
      "Notification" in window &&
      (Notification as any).permission === "granted"
    ) {
      this.messagingService.requestNotifications();
    }

    await this.finishAuth(session.isNewUser);
  }

  async forgotPassword() {
    if (!this.email) {
      await this.presentAlert("generic.error", "pages.auth.error.invalidEmail");
      return;
    }

    const response = await this.sendingPasswordReset.run(() =>
      this.serverActionsService.users.forgotPassword(
        {
          email: this.email,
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

    await this.presentAlert(
      "pages.auth.forgot.alert.header",
      "pages.auth.forgot.alert.message",
    );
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
