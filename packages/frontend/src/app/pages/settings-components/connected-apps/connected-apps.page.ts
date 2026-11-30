import { Component, inject, ChangeDetectionStrategy } from "@angular/core";
import { AlertController, ToastController } from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import { Clipboard } from "@capacitor/clipboard";
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonBackButton,
  IonTitle,
  IonContent,
  IonList,
  IonListHeader,
  IonItemGroup,
  IonItem,
  IonLabel,
  IonNote,
  IonInput,
  IonCheckbox,
  IonSelect,
  IonSelectOption,
  IonButton,
  IonIcon,
} from "@ionic/angular";
import { copyOutline } from "ionicons/icons";
import { addIcons } from "ionicons";
import { OAUTH_SCOPES, type OAuthScope } from "@recipesage/util/shared";

import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { RouteMap, UtilService } from "../../../services/util.service";
import { LoadingService } from "../../../services/loading.service";
import { ServerActionsService } from "../../../services/server-actions.service";
import type {
  RouterInputs,
  RouterOutputs,
} from "../../../services/server-actions/actions-base";
import { serverConfig } from "../../../utils/serverConfig";
import { OAUTH_SCOPE_I18N } from "../../../utils/OAUTH_SCOPE_I18N";

type ExpiresInDays =
  RouterInputs["personalAccessTokens"]["createPersonalAccessToken"]["expiresInDays"];

@Component({
  standalone: true,
  selector: "page-connected-apps",
  templateUrl: "connected-apps.page.html",
  styleUrls: ["connected-apps.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonTitle,
    IonContent,
    IonList,
    IonListHeader,
    IonItemGroup,
    IonItem,
    IonLabel,
    IonNote,
    IonInput,
    IonCheckbox,
    IonSelect,
    IonSelectOption,
    IonButton,
    IonIcon,
  ],
})
export class ConnectedAppsPage {
  private alertCtrl = inject(AlertController);
  private toastCtrl = inject(ToastController);
  private translate = inject(TranslateService);
  private utilService = inject(UtilService);
  private loadingService = inject(LoadingService);
  private serverActionsService = inject(ServerActionsService);

  defaultBackHref: string = RouteMap.SettingsPage.getPath();
  legalHref: string = RouteMap.LegalPage.getPath();

  connectionAddress = `${serverConfig.apiBase}mcp`;

  oauthScopes = OAUTH_SCOPES;

  connections: RouterOutputs["oauth"]["getOAuthConnections"] = [];
  personalAccessTokens: RouterOutputs["personalAccessTokens"]["getPersonalAccessTokens"] =
    [];

  loading = true;
  connectionsLoadFailed = false;
  personalAccessTokensLoadFailed = false;
  creatingToken = false;

  newTokenName = "";
  newTokenScopes = new Set<OAuthScope>(OAUTH_SCOPES);
  newTokenExpiresInDays: ExpiresInDays = 90;
  createdToken?: string;

  constructor() {
    addIcons({ copyOutline });
  }

  ionViewWillEnter() {
    this.load();
  }

  async load() {
    const loading = this.loadingService.start();
    const [connections, personalAccessTokens] = await Promise.all([
      this.serverActionsService.oauth.getOAuthConnections(),
      this.serverActionsService.personalAccessTokens.getPersonalAccessTokens(),
    ]);
    loading.dismiss();

    this.connectionsLoadFailed = !connections;
    this.personalAccessTokensLoadFailed = !personalAccessTokens;
    if (connections) this.connections = connections;
    if (personalAccessTokens) this.personalAccessTokens = personalAccessTokens;
    this.loading = false;
  }

  getScopeI18nKey(scope: OAuthScope) {
    return OAUTH_SCOPE_I18N[scope];
  }

  formatDate(date: Date) {
    return date.toLocaleDateString(this.utilService.getCurrentLocale(), {
      dateStyle: "medium",
    });
  }

  isExpired(date: Date) {
    return date.getTime() < Date.now();
  }

  toggleNewTokenScope(scope: OAuthScope, checked: boolean) {
    if (checked) {
      this.newTokenScopes.add(scope);
    } else {
      this.newTokenScopes.delete(scope);
    }
  }

  private copyWithTextarea(text: string) {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(textarea);
    return copied;
  }

  async copy(text: string) {
    let copied = true;
    try {
      await Clipboard.write({
        string: text,
      });
    } catch {
      copied = this.copyWithTextarea(text);
    }

    const toast = await this.toastCtrl.create({
      message: await this.translate
        .get(
          copied
            ? "pages.connectedApps.copied"
            : "pages.connectedApps.copyFailed",
        )
        .toPromise(),
      duration: 3000,
    });
    toast.present();
  }

  async removeConnection(
    connection: RouterOutputs["oauth"]["getOAuthConnections"][number],
  ) {
    const header = await this.translate
      .get("pages.connectedApps.connections.removeConfirm.header")
      .toPromise();
    const message = await this.translate
      .get("pages.connectedApps.connections.removeConfirm.message", {
        name: connection.clientName || connection.clientId || "",
      })
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const remove = await this.translate
      .get("pages.connectedApps.connections.remove")
      .toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: cancel,
          role: "cancel",
        },
        {
          text: remove,
          role: "destructive",
          handler: async () => {
            const loading = this.loadingService.start();
            await this.serverActionsService.oauth.revokeOAuthConnection({
              id: connection.id,
            });
            loading.dismiss();
            this.load();
          },
        },
      ],
    });
    alert.present();
  }

  async deletePersonalAccessToken(
    personalAccessToken: RouterOutputs["personalAccessTokens"]["getPersonalAccessTokens"][number],
  ) {
    const header = await this.translate
      .get("pages.connectedApps.tokens.deleteConfirm.header")
      .toPromise();
    const message = await this.translate
      .get("pages.connectedApps.tokens.deleteConfirm.message", {
        name: personalAccessToken.name,
      })
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const deleteText = await this.translate.get("generic.delete").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: cancel,
          role: "cancel",
        },
        {
          text: deleteText,
          role: "destructive",
          handler: async () => {
            const loading = this.loadingService.start();
            await this.serverActionsService.personalAccessTokens.deletePersonalAccessToken(
              {
                id: personalAccessToken.id,
              },
            );
            loading.dismiss();
            this.load();
          },
        },
      ],
    });
    alert.present();
  }

  async createPersonalAccessToken() {
    const name = this.newTokenName.trim();
    const scopes = OAUTH_SCOPES.filter((scope) =>
      this.newTokenScopes.has(scope),
    );

    let validationMessageKey: string | undefined;
    if (!name) {
      validationMessageKey = "pages.connectedApps.tokens.create.nameRequired";
    } else if (!scopes.length) {
      validationMessageKey = "pages.connectedApps.tokens.create.scopesRequired";
    }

    if (validationMessageKey) {
      const message = await this.translate
        .get(validationMessageKey)
        .toPromise();
      const okay = await this.translate.get("generic.okay").toPromise();
      const alert = await this.alertCtrl.create({
        message,
        buttons: [
          {
            text: okay,
          },
        ],
      });
      alert.present();
      return;
    }

    if (this.creatingToken) return;
    this.creatingToken = true;

    const loading = this.loadingService.start();
    const response =
      await this.serverActionsService.personalAccessTokens.createPersonalAccessToken(
        {
          name,
          scopes,
          expiresInDays: this.newTokenExpiresInDays,
        },
      );
    loading.dismiss();
    this.creatingToken = false;
    if (!response) return;

    this.createdToken = response.token;
    this.newTokenName = "";
    this.newTokenScopes = new Set(OAUTH_SCOPES);
    this.newTokenExpiresInDays = 90;
    this.load();
  }

  dismissCreatedToken() {
    this.createdToken = undefined;
  }
}
