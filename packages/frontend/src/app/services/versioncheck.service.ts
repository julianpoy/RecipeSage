import { Injectable, inject } from "@angular/core";
import { Capacitor } from "@capacitor/core";
import { AlertController } from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import { IS_SELFHOST } from "../../environments/environment";
import { getElectronAPI } from "../utils/electron";
import { fetchMinimumVersion } from "../utils/fetchMinimumVersion";
import { forceSWUpdate } from "../utils/forceSWUpdate";
import { getAppVersion } from "../utils/getAppVersion";
import { isOlderVersion } from "../utils/isOlderVersion";
import { serverConfig } from "../utils/serverConfig";

const UNRELEASED_VERSIONS = ["development", "stg"];

@Injectable({
  providedIn: "root",
})
export class VersionCheckService {
  private alertCtrl = inject(AlertController);
  private translate = inject(TranslateService);

  private tooOldCheck?: Promise<boolean>;

  async checkVersion() {
    if (!(await this.isVersionTooOld())) return;

    const electronAPI = getElectronAPI();
    if (electronAPI) {
      await electronAPI.showUpdateRequiredMessage();
    } else if (Capacitor.isNativePlatform()) {
      await this.showUpdateFromAppStoreAlert();
    } else {
      await this.showOutOfDateAlert();
    }
  }

  isVersionTooOld(): Promise<boolean> {
    this.tooOldCheck ??= this.compareWithMinimumVersion();
    return this.tooOldCheck;
  }

  private async compareWithMinimumVersion(): Promise<boolean> {
    if (IS_SELFHOST || serverConfig.preset === "custom") return false;

    const version = getAppVersion();
    if (!version || UNRELEASED_VERSIONS.includes(version)) return false;

    try {
      const minimumVersion = await fetchMinimumVersion();
      return !!minimumVersion && isOlderVersion(version, minimumVersion);
    } catch (e) {
      console.log("Unable to check for update.", e);
      return false;
    }
  }

  private async showUpdateFromAppStoreAlert() {
    const header = await this.translate
      .get("services.versionCheck.outOfDate.header")
      .toPromise();
    const subHeader = await this.translate
      .get("services.versionCheck.outOfDate.appStoreMessage")
      .toPromise();
    const okay = await this.translate.get("generic.okay").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      subHeader,
      buttons: [{ text: okay, role: "cancel" }],
    });
    await alert.present();
  }

  private async showOutOfDateAlert() {
    const header = await this.translate
      .get("services.versionCheck.outOfDate.header")
      .toPromise();
    const subHeader = await this.translate
      .get("services.versionCheck.outOfDate.message")
      .toPromise();
    const okay = await this.translate.get("generic.okay").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      subHeader,
      buttons: [
        {
          text: okay,
          role: "cancel",
          handler: () => {
            forceSWUpdate().finally(() => {
              window.location.reload();
            });
          },
        },
      ],
    });
    await alert.present();
  }
}
