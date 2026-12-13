import {
  Component,
  EffectRef,
  Signal,
  effect,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import { AlertController, NavController } from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import dayjs from "dayjs";

import {
  UtilService,
  RouteMap,
  AuthType,
} from "../../../services/util.service";
import { CapabilitiesService } from "../../../services/capabilities.service";
import { getQueryParam } from "../../../utils/queryParams";
import { ServerActionsService } from "../../../services/server-actions.service";
import { RefreshableSignal } from "../../../services/server-actions/actions-base";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@recipesage/trpc";

type RouterOutputs = inferRouterOutputs<AppRouter>;
import { appIdbStorageManager } from "../../../utils/appIdbStorageManager";
import { createBusyState } from "../../../utils/createBusyState";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { NullStateComponent } from "../../../components/null-state/null-state.component";
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonBackButton,
  IonTitle,
  IonContent,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonItemGroup,
  IonNote,
  IonInput,
  IonButton,
  IonSpinner,
} from "@ionic/angular";

@Component({
  standalone: true,
  selector: "page-account",
  templateUrl: "account.page.html",
  styleUrls: ["account.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    NullStateComponent,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonTitle,
    IonContent,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonItemGroup,
    IonNote,
    IonInput,
    IonButton,
    IonSpinner,
  ],
})
export class AccountPage {
  private navCtrl = inject(NavController);
  private translate = inject(TranslateService);
  private alertCtrl = inject(AlertController);
  private utilService = inject(UtilService);
  private serverActionsService = inject(ServerActionsService);
  private capabilitiesService = inject(CapabilitiesService);

  defaultBackHref: string = RouteMap.SettingsPage.getPath();
  contributePath: string = RouteMap.ContributePage.getPath();

  private meQuery: RefreshableSignal<RouterOutputs["users"]["getMe"]>;
  me: Signal<RouterOutputs["users"]["getMe"] | undefined>;

  myStats: RouterOutputs["users"]["getMyStats"] | null = null;

  myCreditUsage: RouterOutputs["users"]["getMyCreditUsage"] | null = null;

  loading = true;
  savingName = createBusyState();
  savingEmail = createBusyState();
  savingPassword = createBusyState();
  deletingAllRecipes = createBusyState();
  deletingAccount = createBusyState();

  name = "";
  nameChanged = false;
  email = "";
  emailChanged = false;
  password = "123456";
  confirmPassword = "";
  passwordChanged = false;

  capabilitySubscriptions: Record<
    string,
    {
      enabled: boolean;
      expires: string | null;
      expired: boolean | null;
    }
  > = {};

  constructor() {
    const resetToken = getQueryParam("token");
    if (resetToken) localStorage.setItem("token", resetToken);

    this.meQuery = this.serverActionsService.users.getMeAsSignal();
    this.me = this.meQuery.value;

    let meRef: EffectRef;
    meRef = effect(() => {
      const me = this.me();
      if (!me) return;
      meRef.destroy();

      void (async () => {
        if (resetToken) {
          const lastUserId = await appIdbStorageManager.getLastSessionUserId();
          if (lastUserId !== me.id) {
            await appIdbStorageManager.deleteAllData();
          }
          await appIdbStorageManager.setSession({
            userId: me.id,
            email: me.email,
            token: resetToken,
          });
        }

        this.name = me.name;
        this.email = me.email;
      })();

      this.buildCapabilitySubscriptions();
    });

    Promise.all([
      this.serverActionsService.users.getMyStats(),
      this.serverActionsService.users.getMyCreditUsage(),
      this.capabilitiesService.updateCapabilities(),
    ])
      .then(([myStats, myCreditUsage]) => {
        if (myStats) this.myStats = myStats;
        if (myCreditUsage) this.myCreditUsage = myCreditUsage;

        this.buildCapabilitySubscriptions();
      })
      .finally(() => {
        this.loading = false;
      });
  }

  buildCapabilitySubscriptions() {
    Object.entries(this.capabilitiesService.capabilities).forEach(
      ([name, enabled]) => {
        const expiry = this.getExpiryForCapability(name);
        this.capabilitySubscriptions[name] = {
          enabled,
          expired: expiry.expired,
          expires: expiry.expires,
        };
      },
    );
  }

  getSubscriptionForCapability(capabilityName: string) {
    const me = this.me();
    if (!me || !me.subscriptions) return null;

    try {
      const matchingSubscriptions = me.subscriptions
        .filter((subscription) =>
          subscription.capabilities.includes(
            capabilityName as (typeof subscription.capabilities)[0],
          ),
        )
        .sort((a, b) => {
          if (a.expires == null) return -1;
          if (b.expires == null) return 1;
          return new Date(b.expires).getTime() - new Date(a.expires).getTime();
        });
      if (matchingSubscriptions) return matchingSubscriptions[0];
    } catch (e) {
      console.error(e);
    }
  }

  getExpiryForCapability(capabilityName: string) {
    const subscription = this.getSubscriptionForCapability(capabilityName);
    if (!subscription)
      return {
        expired: null,
        expires: null,
      };
    if (!subscription.expires)
      return {
        expired: false,
        expires: null,
      };

    const expires = new Date(subscription.expires);
    return {
      expired: new Date(subscription.expires) < new Date(),
      expires: dayjs(expires).format("YYYY-MM-DD"),
    };
  }

  async saveName() {
    const okay = await this.translate.get("generic.okay").toPromise();

    if (!this.name.trim()) {
      const header = await this.translate.get("generic.error").toPromise();
      const message = await this.translate
        .get("pages.account.nameRequired")
        .toPromise();

      const errorToast = await this.alertCtrl.create({
        header,
        message,
        buttons: [
          {
            text: okay,
          },
        ],
      });
      errorToast.present();
      return;
    }

    const response = await this.savingName.run(() =>
      this.serverActionsService.users.updateUser({
        name: this.name,
      }),
    );
    if (!response) return;

    this.nameChanged = false;

    const message = await this.translate
      .get("pages.account.nameUpdated")
      .toPromise();

    const tst = await this.alertCtrl.create({
      message,
      buttons: [
        {
          text: okay,
        },
      ],
    });
    tst.present();
  }

  async saveEmail() {
    const okay = await this.translate.get("generic.okay").toPromise();

    if (!this.email.trim()) {
      const message = await this.translate
        .get("pages.account.emailRequired")
        .toPromise();

      (
        await this.alertCtrl.create({
          message,
          buttons: [
            {
              text: okay,
            },
          ],
        })
      ).present();
      return;
    }

    const response = await this.savingEmail.run(() =>
      this.serverActionsService.users.updateUser(
        {
          email: this.email,
        },
        {
          400: async () => {
            const message = await this.translate
              .get("pages.account.emailInvalid")
              .toPromise();

            (
              await this.alertCtrl.create({
                message,
              })
            ).present();
          },
          409: async () => {
            const message = await this.translate
              .get("pages.account.emailConflict")
              .toPromise();

            (
              await this.alertCtrl.create({
                message,
              })
            ).present();
          },
        },
      ),
    );
    if (!response) return;

    this.emailChanged = false;

    const message = await this.translate
      .get("pages.account.emailUpdated")
      .toPromise();

    const tst = await this.alertCtrl.create({
      message,
      buttons: [
        {
          text: okay,
        },
      ],
    });
    tst.present();
  }

  async savePassword() {
    const okay = await this.translate.get("generic.okay").toPromise();

    if (this.password !== this.confirmPassword) {
      const message = await this.translate
        .get("pages.account.passwordMatch")
        .toPromise();

      const tst = await this.alertCtrl.create({
        message,
        buttons: [
          {
            text: okay,
          },
        ],
      });
      tst.present();
      return;
    }

    if (this.password.length < 6) {
      const message = await this.translate
        .get("pages.account.passwordLength")
        .toPromise();

      const tst = await this.alertCtrl.create({
        message,
        buttons: [
          {
            text: okay,
          },
        ],
      });
      tst.present();
      return;
    }

    const response = await this.savingPassword.run(() =>
      this.serverActionsService.users.updateUser({
        password: this.password,
      }),
    );
    if (!response) return;

    this.password = "*".repeat(this.password.length);
    this.passwordChanged = false;
    this.confirmPassword = "";

    localStorage.removeItem("token");
    await appIdbStorageManager.removeSession();

    const header = await this.translate
      .get("pages.account.passwordUpdated.header")
      .toPromise();
    const message = await this.translate
      .get("pages.account.passwordUpdated.message")
      .toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: okay,
          handler: () => {
            this.navCtrl.navigateRoot(
              RouteMap.AuthPage.getPath(AuthType.Login),
            );
          },
        },
      ],
    });
    alert.present();
  }

  async deleteAccount() {
    const header = await this.translate
      .get("pages.account.deleteAccount.header")
      .toPromise();
    const message = await this.translate
      .get("pages.account.deleteAccount.message")
      .toPromise();
    const confirm = await this.translate.get("generic.delete").toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: cancel,
          handler: () => {},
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

    const response = await this.deletingAccount.run(() =>
      this.serverActionsService.users.deleteUser(),
    );
    if (!response) return;

    localStorage.removeItem("token");
    await appIdbStorageManager.removeSession();

    this.navCtrl.navigateRoot(RouteMap.AuthPage.getPath(AuthType.Login));
  }

  async deleteAllRecipes() {
    const header = await this.translate
      .get("pages.account.deleteAllRecipes.header")
      .toPromise();
    const message = await this.translate
      .get("pages.account.deleteAllRecipes.message")
      .toPromise();
    const confirm = await this.translate
      .get("pages.account.deleteAllRecipes.confirm")
      .toPromise();
    const okay = await this.translate.get("generic.okay").toPromise();
    const successHeader = await this.translate
      .get("pages.account.deleteAllRecipes.success.header")
      .toPromise();
    const successMessage = await this.translate
      .get("pages.account.deleteAllRecipes.success")
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: cancel,
          handler: () => {},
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

    const response = await this.deletingAllRecipes.run(() =>
      this.serverActionsService.recipes.deleteAllRecipes(),
    );
    if (!response) return;

    (
      await this.alertCtrl.create({
        header: successHeader,
        message: successMessage,
        buttons: [
          {
            text: okay,
          },
        ],
      })
    ).present();
  }

  formatDate(date: Date) {
    return this.utilService.formatDate(date, {
      now: true,
    });
  }
}
