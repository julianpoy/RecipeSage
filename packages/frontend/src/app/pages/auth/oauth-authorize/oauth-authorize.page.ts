import { Component, inject, ChangeDetectionStrategy } from "@angular/core";
import { ActivatedRoute } from "@angular/router";
import { ModalController } from "@ionic/angular";
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonList,
  IonItem,
  IonLabel,
  IonIcon,
  IonButton,
  IonSpinner,
} from "@ionic/angular";
import { checkmarkCircleOutline } from "ionicons/icons";
import { addIcons } from "ionicons";
import type { SessionDTO } from "@recipesage/prisma";
import type { OAuthScope } from "@recipesage/util/shared";

import { IS_SELFHOST } from "../../../../environments/environment";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { LogoIconComponent } from "../../../components/logo-icon/logo-icon.component";
import { appIdbStorageManager } from "../../../utils/appIdbStorageManager";
import { serverConfig } from "../../../utils/serverConfig";
import { OAUTH_SCOPE_I18N } from "../../../utils/OAUTH_SCOPE_I18N";
import { AuthPage } from "../auth.page";
import { ServerActionsService } from "../../../services/server-actions.service";
import type { RouterOutputs } from "../../../services/server-actions/actions-base";

@Component({
  standalone: true,
  selector: "page-oauth-authorize",
  templateUrl: "./oauth-authorize.page.html",
  styleUrls: ["./oauth-authorize.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    LogoIconComponent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonList,
    IonItem,
    IonLabel,
    IonIcon,
    IonButton,
    IonSpinner,
  ],
})
export class OAuthAuthorizePage {
  private route = inject(ActivatedRoute);
  private modalCtrl = inject(ModalController);
  private serverActionsService = inject(ServerActionsService);

  isSelfHost = IS_SELFHOST;

  uid: string;
  errorCode?: string;

  loading = true;
  invalidRequest = false;
  submitting = false;

  session?: SessionDTO;
  interaction?: RouterOutputs["oauth"]["getOAuthInteraction"];

  constructor() {
    addIcons({ checkmarkCircleOutline });

    this.uid = this.route.snapshot.paramMap.get("uid") || "";
    this.errorCode = this.route.snapshot.queryParamMap.get("code") || undefined;
  }

  async ionViewWillEnter() {
    if (this.route.snapshot.data["isOAuthError"] || !this.uid) {
      this.invalidRequest = true;
      this.loading = false;
      return;
    }

    const signedIn = await this.loadInteraction();
    if (!signedIn) await this.signIn();
  }

  async signIn() {
    const authModal = await this.modalCtrl.create({
      component: AuthPage,
      backdropDismiss: false,
    });
    await authModal.present();
    await authModal.onDidDismiss();

    await this.loadInteraction();
  }

  async useDifferentAccount() {
    await this.clearSession();
    await this.signIn();
  }

  private async clearSession() {
    localStorage.removeItem("token");
    await appIdbStorageManager.deleteAllData();
    this.session = undefined;
  }

  private async loadInteraction() {
    this.loading = true;

    const session = await appIdbStorageManager.getSession();
    if (!session) {
      this.session = undefined;
      this.loading = false;
      return false;
    }

    let sessionExpired = false;
    const interaction =
      await this.serverActionsService.oauth.getOAuthInteraction(
        {
          uid: this.uid,
        },
        {
          401: () => {
            sessionExpired = true;
          },
          404: () => {
            this.invalidRequest = true;
          },
        },
      );

    if (sessionExpired) {
      await this.clearSession();
      this.loading = false;
      return false;
    }

    this.session = session;
    this.interaction = interaction;
    if (!interaction) this.invalidRequest = true;
    this.loading = false;
    return true;
  }

  getScopeI18nKey(scope: OAuthScope) {
    return OAUTH_SCOPE_I18N[scope];
  }

  allow() {
    if (!this.session || this.submitting) return;
    this.submitting = true;

    this.submitForm("confirm", {
      token: this.session.token,
    });
  }

  deny() {
    if (this.submitting) return;
    this.submitting = true;

    this.submitForm("abort", {});
  }

  private submitForm(
    action: "confirm" | "abort",
    fields: Record<string, string>,
  ) {
    const form = document.createElement("form");
    form.method = "POST";
    form.action = `${serverConfig.apiBase}oauth/interaction/${encodeURIComponent(this.uid)}/${action}`;

    for (const [name, value] of Object.entries(fields)) {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = name;
      input.value = value;
      form.appendChild(input);
    }

    document.body.appendChild(form);
    form.submit();
  }
}
