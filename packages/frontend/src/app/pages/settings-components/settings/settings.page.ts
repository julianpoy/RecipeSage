import {
  Component,
  OnDestroy,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import { Router } from "@angular/router";
import {
  NavController,
  AlertController,
  ModalController,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";

import {
  AuthType,
  RouteMap,
  UtilService,
} from "../../../services/util.service";
import { PreferencesService } from "../../../services/preferences.service";
import {
  AppTheme,
  CookModePreferenceKey,
  encryptUtf8WithRSAKey,
  GlobalPreferenceKey,
  MyRecipesIncludeFriendsOptions,
  MyRecipesPreferenceKey,
  OfflineModePromptOptions,
  PreferencesSync,
  RecipeDetailsPreferenceKey,
  RecipeDetailsLayoutOptions,
  StartPageOptions,
  SupportedLanguages,
  TimerPreferenceKey,
} from "@recipesage/util/shared";
import { OfflineModeService } from "../../../services/offline-mode.service";
import {
  FeatureFlagService,
  FeatureFlagKeys,
} from "../../../services/feature-flag.service";
import {
  QuickTutorialService,
  QuickTutorialOptions,
} from "../../../services/quick-tutorial.service";
import { SwCommunicationService } from "../../../services/sw-communication.service";
import { FontSizeModalComponent } from "../../../components/font-size-modal/font-size-modal.component";
import { TimerSoundModalComponent } from "../../../components/timer-sound-modal/timer-sound-modal.component";
import { LogoutService } from "../../../services/logout.service";
import { EventName, EventService } from "../../../services/event.service";
import { RecipeCompletionTrackerService } from "../../../services/recipe-completion-tracker.service";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { TimerService } from "../../../services/timer.service";
import { DebugStoreService } from "../../../services/debugStore.service";
import { DEBUG_DUMP_PUBLIC_KEY } from "../../../utils/localDb/DEBUG_DUMP_PUBLIC_KEY";
import { downloadBlobpartsAsFile } from "../../../utils/downloadBlobpartsAsFile";
import { getTimerSound } from "../../../utils/getTimerSound";
import { IS_NATIVE_IOS } from "../../../utils/isNativeIOS";
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonMenuButton,
  IonBackButton,
  IonTitle,
  IonContent,
  IonList,
  IonListHeader,
  IonItemGroup,
  IonItem,
  IonIcon,
  IonLabel,
  IonNote,
  IonToggle,
  IonSelect,
  IonSelectOption,
} from "@ionic/angular";
import {
  browsersOutline,
  brushOutline,
  bugOutline,
  closeOutline,
  cloudDownloadOutline,
  cloudOfflineOutline,
  cloudUploadOutline,
  fitnessOutline,
  homeOutline,
  languageOutline,
  linkOutline,
  listOutline,
  logOutOutline,
  notificationsOutline,
  peopleOutline,
  personOutline,
  restaurantOutline,
  serverOutline,
  syncOutline,
  tabletLandscapeOutline,
  textOutline,
  timerOutline,
  trashBinOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "page-settings",
  templateUrl: "settings.page.html",
  styleUrls: ["settings.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonMenuButton,
    IonBackButton,
    IonTitle,
    IonContent,
    IonList,
    IonListHeader,
    IonItemGroup,
    IonItem,
    IonIcon,
    IonLabel,
    IonNote,
    IonToggle,
    IonSelect,
    IonSelectOption,
  ],
})
export class SettingsPage implements OnDestroy {
  private events = inject(EventService);
  private navCtrl = inject(NavController);
  private router = inject(Router);
  private translate = inject(TranslateService);
  private alertCtrl = inject(AlertController);
  private modalCtrl = inject(ModalController);
  private utilService = inject(UtilService);
  private swCommunicationService = inject(SwCommunicationService);
  private preferencesService = inject(PreferencesService);
  private featureFlagService = inject(FeatureFlagService);
  private quickTutorialService = inject(QuickTutorialService);
  private logoutService = inject(LogoutService);
  private recipeCompletionTrackerService = inject(
    RecipeCompletionTrackerService,
  );
  private debugStoreService = inject(DebugStoreService);
  private offlineModeService = inject(OfflineModeService);
  timerService = inject(TimerService);

  preferences = this.preferencesService.preferences;
  preferenceKeys = GlobalPreferenceKey;
  offlineModePromptOptions = OfflineModePromptOptions;
  recipeDetailsPreferenceKeys = RecipeDetailsPreferenceKey;
  recipeLayoutOptions = RecipeDetailsLayoutOptions;
  myRecipesPreferenceKeys = MyRecipesPreferenceKey;
  includeFriendsOptions = MyRecipesIncludeFriendsOptions;
  timerPreferenceKeys = TimerPreferenceKey;
  getTimerSound = getTimerSound;

  offlineModeEnabled = this.offlineModeService.enabled;

  featureFlags = this.featureFlagService.flags;
  featureFlagKeys = FeatureFlagKeys;

  showSplitPaneOption = false;
  showServerSettings =
    this.featureFlagService.flags[FeatureFlagKeys.EnableServerSettings];

  language: SupportedLanguages | "navigator" =
    this.preferences[GlobalPreferenceKey.Language] || "navigator";
  languageOptions: [SupportedLanguages, string][] = [];
  languageSelectInterfaceOptions = {};

  fontSize = this.preferences[GlobalPreferenceKey.FontSize];
  cookModeFontSize = this.preferences[CookModePreferenceKey.FontSize];
  startPageOptions = StartPageOptions;
  isLoggedIn: boolean = false;

  showBack = false;
  defaultBackHref: string = RouteMap.MorePage.getPath();

  constructor() {
    if (this.router.currentNavigation()?.extras.state?.showBack) {
      this.showBack = true;
    }

    addIcons({
      browsersOutline,
      brushOutline,
      bugOutline,
      closeOutline,
      cloudDownloadOutline,
      cloudOfflineOutline,
      cloudUploadOutline,
      fitnessOutline,
      homeOutline,
      languageOutline,
      linkOutline,
      listOutline,
      logOutOutline,
      notificationsOutline,
      peopleOutline,
      personOutline,
      restaurantOutline,
      serverOutline,
      syncOutline,
      tabletLandscapeOutline,
      textOutline,
      timerOutline,
      trashBinOutline,
    });
    try {
      this.showSplitPaneOption = !IS_NATIVE_IOS && screen.width >= 1200;
    } catch (e) {
      console.error("Could not get screen width", e);
    }

    try {
      this.languageOptions = [];
      for (const supportedLanguage of Object.values(SupportedLanguages)) {
        const locale = new Intl.DisplayNames(supportedLanguage, {
          type: "language",
          fallback: "code",
        });

        this.languageOptions.push([
          supportedLanguage,
          locale.of(supportedLanguage) || supportedLanguage,
        ]);
      }
      this.languageOptions = this.languageOptions.sort((a, b) =>
        a[1].localeCompare(b[1]),
      );
    } catch (e) {
      console.error("Intl not supported");
      this.languageOptions = Object.values(SupportedLanguages).map((code) => [
        code,
        code,
      ]);
    }

    (async () => {
      this.languageSelectInterfaceOptions = {
        header: await this.translate.get("pages.settings.language").toPromise(),
        cssClass: "language-select-alert",
      };
    })();

    this.events.subscribe(
      EventName.ApplicationOfflineModeChanged,
      this.syncOfflineModeToggle,
    );
  }

  ngOnDestroy() {
    this.events.unsubscribe(
      EventName.ApplicationOfflineModeChanged,
      this.syncOfflineModeToggle,
    );
  }

  ionViewWillEnter() {
    this.isLoggedIn = this.utilService.isLoggedIn();
  }

  private syncOfflineModeToggle = () => {
    this.offlineModeEnabled = this.offlineModeService.enabled;
  };

  async offlineModeChanged() {
    await this.offlineModeService.setEnabled(this.offlineModeEnabled);
    this.offlineModeEnabled = this.offlineModeService.enabled;
  }

  async logout() {
    await this.logoutService.logout();

    this.navCtrl.navigateRoot(RouteMap.AuthPage.getPath(AuthType.Login));
  }

  savePreferences() {
    this.preferencesService.save();
  }

  toggleSplitPane() {
    this.events.publish(EventName.ApplicationSplitPaneChanged);

    if (this.preferences[GlobalPreferenceKey.EnableSplitPane]) {
      this.quickTutorialService.triggerQuickTutorial(
        QuickTutorialOptions.SplitPaneView,
      );
    }
  }

  async exportDebugStore() {
    const dump = await this.debugStoreService.createDebugDump();
    const strDump = this.debugStoreService.stringifyDebugDump(dump);

    const encryptedDump = await encryptUtf8WithRSAKey(
      strDump,
      DEBUG_DUMP_PUBLIC_KEY,
    );

    await downloadBlobpartsAsFile({
      data: [JSON.stringify(encryptedDump)],
      mimetype: "application/json",
      filename: `recipesage-debugDump-${Date.now()}.json`,
    });
  }

  async triggerSync() {
    await this.swCommunicationService.triggerFullCacheSync(true);

    const header = await this.translate
      .get("pages.settings.sync.header")
      .toPromise();
    const message = await this.translate
      .get("pages.settings.sync.message")
      .toPromise();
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

  async togglePreferencesSync(event: any) {
    const value = event.detail.checked
      ? PreferencesSync.Enabled
      : PreferencesSync.Disabled;

    if (value === PreferencesSync.Disabled) {
      this.preferences[GlobalPreferenceKey.PreferencesSync] = value;
      this.preferencesService.save();
      return;
    }

    const header = await this.translate
      .get("pages.settings.preferencesSync.header")
      .toPromise();
    const message = await this.translate
      .get("pages.settings.preferencesSync.message")
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const local = await this.translate
      .get("pages.settings.preferencesSync.local")
      .toPromise();
    const remote = await this.translate
      .get("pages.settings.preferencesSync.remote")
      .toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: cancel,
          handler: () => {
            window.location.reload();
          },
        },
        {
          text: local,
          handler: () => {
            this.preferences[GlobalPreferenceKey.PreferencesSync] = value;
            this.preferencesService.saveAllToServer();
          },
        },
        {
          text: remote,
          handler: () => {
            this.preferences[GlobalPreferenceKey.PreferencesSync] = value;
            // Must persist preferences local-only first so that the sync setting is preserved
            this.preferencesService.save(true);
            // Load cloud settings into our local, (they are not saved to localstorage yet)
            this.preferencesService.load();
            // Persist cloud-downloaded settings to localstorage
            this.preferencesService.save(true);
          },
        },
      ],
    });

    alert.present();
  }

  async resetCompletion() {
    const header = await this.translate
      .get("pages.settings.resetCompletion.header")
      .toPromise();
    const message = await this.translate
      .get("pages.settings.resetCompletion.message")
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const del = await this.translate.get("generic.delete").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: cancel,
        },
        {
          text: del,
          handler: () => {
            this.recipeCompletionTrackerService.reset();
          },
        },
      ],
    });

    alert.present();
  }

  async resetPreferences() {
    const header = await this.translate
      .get("pages.settings.resetPrefs.header")
      .toPromise();
    const message = await this.translate
      .get("pages.settings.resetPrefs.message")
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const del = await this.translate.get("generic.delete").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: cancel,
        },
        {
          text: del,
          handler: () => {
            this.preferencesService.resetToDefaults();
          },
        },
      ],
    });

    alert.present();
  }

  languageChanged() {
    const newLang = this.language === "navigator" ? null : this.language;
    this.preferences[GlobalPreferenceKey.Language] = newLang;
    this.preferencesService.save();

    const language = newLang || this.utilService.getAppBrowserLang();
    this.translate.use(language);
    this.utilService.setHtmlBrowserLang(language);

    this.events.publish(EventName.ApplicationLanguageChanged);
  }

  fontSizeChanged() {
    this.preferences[GlobalPreferenceKey.FontSize] = this.fontSize;
    this.preferencesService.save();

    this.utilService.setFontSize(this.fontSize);
  }

  async showFontSizePopover() {
    const fontSizeModal = await this.modalCtrl.create({
      component: FontSizeModalComponent,
      componentProps: {
        fontSize: this.fontSize,
      },
    });

    await fontSizeModal.present();

    const { data } = await fontSizeModal.onDidDismiss();
    if (!data) return;

    this.fontSize = data.fontSize;

    this.fontSizeChanged();
  }

  cookModeFontSizeChanged() {
    this.preferences[CookModePreferenceKey.FontSize] = this.cookModeFontSize;
    this.preferencesService.save();
  }

  async showCookModeFontSizePopover() {
    const fontSizeModal = await this.modalCtrl.create({
      component: FontSizeModalComponent,
      componentProps: {
        fontSize: this.cookModeFontSize,
      },
    });

    await fontSizeModal.present();

    const { data } = await fontSizeModal.onDidDismiss();
    if (!data) return;

    this.cookModeFontSize = data.fontSize;

    this.cookModeFontSizeChanged();
  }

  themeChanged() {
    this.preferencesService.save();

    this.utilService.setAppTheme(this.preferences[GlobalPreferenceKey.Theme]);
  }

  async showTimerSoundModal() {
    const timerSoundModal = await this.modalCtrl.create({
      component: TimerSoundModalComponent,
      componentProps: {
        timerSound: this.preferences[TimerPreferenceKey.Sound],
      },
    });

    await timerSoundModal.present();

    const { data } = await timerSoundModal.onDidDismiss();
    if (!data) return;

    this.preferences[TimerPreferenceKey.Sound] = data.timerSound;
    this.preferencesService.save();
  }

  startPageChanged() {
    this.preferencesService.save();
  }

  async appThemeChanged() {
    if (this.preferences[GlobalPreferenceKey.Theme] === "black") {
      const header = await this.translate
        .get("pages.settings.oled.header")
        .toPromise();
      const message = await this.translate
        .get("pages.settings.oled.message")
        .toPromise();
      const cancel = await this.translate.get("generic.cancel").toPromise();
      const okay = await this.translate.get("generic.okay").toPromise();

      const alert = await this.alertCtrl.create({
        header,
        message,
        buttons: [
          {
            text: cancel,
            handler: () => {
              this.preferences[GlobalPreferenceKey.Theme] = AppTheme.Default;
              this.themeChanged();
            },
          },
          {
            text: okay,
            handler: () => {
              this.themeChanged();
            },
          },
        ],
      });

      alert.present();
    } else {
      this.themeChanged();
    }
  }

  goToImport() {
    this.navCtrl.navigateForward(RouteMap.ImportPage.getPath());
  }

  goToExport() {
    this.navCtrl.navigateForward(RouteMap.ExportPage.getPath());
  }

  goToJobs() {
    this.navCtrl.navigateForward(RouteMap.JobsPage.getPath());
  }

  goToAccount() {
    this.navCtrl.navigateForward(RouteMap.AccountPage.getPath());
  }

  goToConnectedApps() {
    this.navCtrl.navigateForward(RouteMap.ConnectedAppsPage.getPath());
  }

  goToServerSettings() {
    this.navCtrl.navigateForward(RouteMap.ServerSettingsPage.getPath());
  }
}
