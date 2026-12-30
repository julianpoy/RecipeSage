import {
  Component,
  inject,
  signal,
  ChangeDetectionStrategy,
} from "@angular/core";
import {
  AlertController,
  ModalController,
  NavController,
} from "@ionic/angular";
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
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@recipesage/trpc";

type RouterOutputs = inferRouterOutputs<AppRouter>;
import { appIdbStorageManager } from "../../../utils/appIdbStorageManager";
import { createBusyState } from "../../../utils/createBusyState";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { NullStateComponent } from "../../../components/null-state/null-state.component";
import { ChangeEmailModalPage } from "./change-email-modal/change-email-modal.page";
import { ChangeNameModalPage } from "./change-name-modal/change-name-modal.page";
import { ChangePasswordModalPage } from "./change-password-modal/change-password-modal.page";
import { LoadErrorComponent } from "../../../components/load-error/load-error.component";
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
    LoadErrorComponent,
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
    IonSpinner,
  ],
})
export class AccountPage {
  private navCtrl = inject(NavController);
  private translate = inject(TranslateService);
  private alertCtrl = inject(AlertController);
  private modalCtrl = inject(ModalController);
  private utilService = inject(UtilService);
  private serverActionsService = inject(ServerActionsService);
  private capabilitiesService = inject(CapabilitiesService);

  defaultBackHref: string = RouteMap.SettingsPage.getPath();
  contributePath: string = RouteMap.ContributePage.getPath();

  me = signal<RouterOutputs["users"]["getMe"] | undefined>(undefined);
  private resetToken = getQueryParam("token");
  private openedFromResetLink = !!this.resetToken;

  myStats: RouterOutputs["users"]["getMyStats"] | null = null;

  myCreditUsage: RouterOutputs["users"]["getMyCreditUsage"] | null = null;

  loading = true;
  deletingAllRecipes = createBusyState();
  deletingAccount = createBusyState();

  capabilitySubscriptions: Record<
    string,
    {
      enabled: boolean;
      expires: string | null;
      expired: boolean | null;
    }
  > = {};

  constructor() {
    if (this.resetToken) localStorage.setItem("token", this.resetToken);

    this.load();
  }

  async load() {
    this.loading = true;

    const [me, myStats, myCreditUsage] = await Promise.all([
      this.serverActionsService.users.getMe(),
      this.serverActionsService.users.getMyStats(),
      this.serverActionsService.users.getMyCreditUsage(),
      this.capabilitiesService.updateCapabilities(),
    ]);

    if (me) {
      if (this.resetToken) {
        const lastUserId = await appIdbStorageManager.getLastSessionUserId();
        if (lastUserId !== me.id) {
          await appIdbStorageManager.deleteAllData();
        }
        await appIdbStorageManager.setSession({
          userId: me.id,
          email: me.email,
          token: this.resetToken,
        });
        this.resetToken = undefined;
      }

      this.me.set(me);
    }
    if (myStats) this.myStats = myStats;
    if (myCreditUsage) this.myCreditUsage = myCreditUsage;

    this.buildCapabilitySubscriptions();
    this.loading = false;

    if (this.openedFromResetLink) await this.changePassword();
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

  private async onDetailsSaved(messageI18n: string) {
    const updatedMe = await this.serverActionsService.users.getMe();
    if (updatedMe) this.me.set(updatedMe);

    const okay = await this.translate.get("generic.okay").toPromise();
    const message = await this.translate.get(messageI18n).toPromise();

    const alert = await this.alertCtrl.create({
      message,
      buttons: [
        {
          text: okay,
        },
      ],
    });
    alert.present();
  }

  async changeName() {
    const me = this.me();
    if (!me) return;

    const modal = await this.modalCtrl.create({
      component: ChangeNameModalPage,
      componentProps: {
        currentName: me.name,
      },
    });
    await modal.present();

    const { data } = await modal.onDidDismiss<{ saved: boolean }>();
    if (!data?.saved) return;

    await this.onDetailsSaved("pages.account.nameUpdated");
  }

  private isCurrentPasswordRequired(
    me: RouterOutputs["users"]["getMe"],
  ): boolean {
    return me.hasPassword && !this.openedFromResetLink;
  }

  async changeEmail() {
    const me = this.me();
    if (!me) return;

    const modal = await this.modalCtrl.create({
      component: ChangeEmailModalPage,
      componentProps: {
        currentEmail: me.email,
        hasPassword: me.hasPassword,
        currentPasswordRequired: this.isCurrentPasswordRequired(me),
      },
    });
    await modal.present();

    const { data } = await modal.onDidDismiss<{ saved: boolean }>();
    if (!data?.saved) return;

    await this.onDetailsSaved("pages.account.emailUpdated");
  }

  async changePassword() {
    const me = this.me();
    if (!me) return;

    const modal = await this.modalCtrl.create({
      component: ChangePasswordModalPage,
      componentProps: {
        currentEmail: me.email,
        hasPassword: me.hasPassword,
        currentPasswordRequired: this.isCurrentPasswordRequired(me),
      },
    });
    await modal.present();

    const { data } = await modal.onDidDismiss<{ saved: boolean }>();
    if (!data?.saved) return;

    localStorage.removeItem("token");
    await appIdbStorageManager.removeSession();

    const okay = await this.translate.get("generic.okay").toPromise();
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
    const recipeShares = await this.deletingAccount.run(() =>
      this.serverActionsService.recipeShares.getRecipeShares({
        direction: "sharedByMe",
      }),
    );
    if (!recipeShares) return;

    const header = await this.translate
      .get("pages.account.deleteAccount.header")
      .toPromise();
    const message = await this.translate
      .get(
        recipeShares.sharedByMe.length
          ? "pages.account.deleteAccount.messageShared"
          : "pages.account.deleteAccount.message",
      )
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
    const recipeShares = await this.deletingAllRecipes.run(() =>
      this.serverActionsService.recipeShares.getRecipeShares({
        direction: "sharedByMe",
      }),
    );
    if (!recipeShares) return;

    const header = await this.translate
      .get("pages.account.deleteAllRecipes.header")
      .toPromise();
    const message = await this.translate
      .get(
        recipeShares.sharedByMe.length
          ? "pages.account.deleteAllRecipes.messageShared"
          : "pages.account.deleteAllRecipes.message",
      )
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
