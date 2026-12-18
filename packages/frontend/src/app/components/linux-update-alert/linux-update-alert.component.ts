import {
  ChangeDetectionStrategy,
  Component,
  type OnDestroy,
  type OnInit,
  inject,
} from "@angular/core";
import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";
import { VersionCheckService } from "../../services/versioncheck.service";
import { getElectronAPI } from "../../utils/electron";
import { getAppVersion } from "../../utils/getAppVersion";
import { isOlderVersion } from "../../utils/isOlderVersion";
import { DOWNLOAD_PAGE_URL, serverConfig } from "../../utils/serverConfig";
import { AlertModalComponent } from "../alert-modal/alert-modal.component";

const LAST_SEEN_VERSION_LOCALSTORAGE_KEY = "lastSeenLinuxUpdateVersion";
const UPDATE_CHECK_INTERVAL = 4 * 60 * 60 * 1000;

@Component({
  standalone: true,
  selector: "linux-update-alert",
  templateUrl: "linux-update-alert.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [...SHARED_UI_IMPORTS, AlertModalComponent],
})
export class LinuxUpdateAlertComponent implements OnInit, OnDestroy {
  private versionCheckService = inject(VersionCheckService);

  isOpen = false;
  latestVersion = "";
  downloadPageUrl = DOWNLOAD_PAGE_URL;

  private updateCheckInterval?: ReturnType<typeof setInterval>;

  ngOnInit() {
    if (!getElectronAPI() || serverConfig.preset === "custom") return;

    this.checkForUpdate();
    this.updateCheckInterval = setInterval(
      () => this.checkForUpdate(),
      UPDATE_CHECK_INTERVAL,
    );
  }

  ngOnDestroy() {
    clearInterval(this.updateCheckInterval);
  }

  private async checkForUpdate() {
    if (await this.versionCheckService.isVersionTooOld()) return;

    const version = getAppVersion();
    const latestVersion = await getElectronAPI()?.fetchLatestLinuxVersion();
    if (!version || !latestVersion) return;
    if (!isOlderVersion(version, latestVersion)) return;

    const lastSeenVersion = localStorage.getItem(
      LAST_SEEN_VERSION_LOCALSTORAGE_KEY,
    );
    if (lastSeenVersion === latestVersion) return;

    localStorage.setItem(LAST_SEEN_VERSION_LOCALSTORAGE_KEY, latestVersion);
    this.latestVersion = latestVersion;
    this.isOpen = true;
  }
}
