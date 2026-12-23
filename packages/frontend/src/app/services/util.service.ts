import { Injectable, inject } from "@angular/core";
import { TranslateService } from "@ngx-translate/core";
import {
  AppTheme,
  SupportedFontSize,
  SupportedLanguages,
} from "@recipesage/util/shared";
import { NavController } from "@ionic/angular";
import dayjs from "dayjs";
import { serverConfig, PUBLIC_WEB_ORIGIN } from "../utils/serverConfig";
import { getIsElectron } from "../utils/electron";
import { getAppVersion } from "../utils/getAppVersion";
import { USE_IOS_MODE } from "../utils/useIOSMode";
import { Capacitor } from "@capacitor/core";
import { EventName, EventService } from "./event.service";

export interface RecipeTemplateModifiers {
  version?: string;
  halfsheet?: boolean;
  verticalInstrIng?: boolean;
  twocolIngr?: boolean;
  titleImage?: boolean;
  hideNotes?: boolean;
  hideSource?: boolean;
  hideSourceURL?: boolean;
  hideRating?: boolean;
  hideNutrition?: boolean;
  hideLinkedRecipes?: boolean;
  showLastMade?: boolean;
  printPreview?: boolean;
  showPrintButton?: boolean;
  print?: boolean; // Triggers immediate print
  scale?: string;
  unitSystem?: string;
  preferredLanguage?: string;
  today?: string;
}

// TODO: Create more types for various page getPath methods
export enum AuthType {
  Login = "login",
  Register = "register",
}

export interface HomePageFilters {
  userId?: string;
  selectedLabels?: string[];
}

export const RouteMap = {
  HomePage: {
    getPath(folder: string, filters?: HomePageFilters) {
      let url = `/list/${folder}`;

      const params = [];
      if (filters?.userId) params.push(`userId=${filters.userId}`);
      if (filters?.selectedLabels) {
        params.push(
          `labels=${filters.selectedLabels
            .map((labelName) => encodeURIComponent(labelName))
            .join(",")}`,
        );
      }

      if (params.length > 0) url += `?${params.join("&")}`;

      return url;
    },
    path: "list/:folder",
  },
  LabelsPage: {
    getPath() {
      return `/labels`;
    },
    path: "labels",
  },
  AboutPage: {
    getPath() {
      return `/about`;
    },
    path: "about",
  },
  AboutDetailsPage: {
    getPath() {
      return `/about/details`;
    },
    path: "about/details",
  },
  DownloadAndInstallPage: {
    getPath() {
      return `/install`;
    },
    path: "install",
  },
  ContactPage: {
    getPath() {
      return `/about/contact`;
    },
    path: "about/contact",
  },
  LegalPage: {
    getPath() {
      return `/legal`;
    },
    path: "legal",
  },
  ContributePage: {
    getPath() {
      return `/contribute`;
    },
    path: "contribute",
  },
  ContributeCancelPage: {
    getPath() {
      return `/contribute/cancel`;
    },
    path: "contribute/cancel",
  },
  ContributeThankYouPage: {
    getPath() {
      return `/contribute/thankyou`;
    },
    path: "contribute/thankyou",
  },
  GetStartedPage: {
    getPath() {
      return `/get-started`;
    },
    path: "get-started",
  },
  WelcomeFlowPage: {
    getPath() {
      return `/welcome-flow`;
    },
    path: "welcome-flow",
  },
  AuthPage: {
    getPath(authType: AuthType) {
      return `/auth/${authType}`;
    },
    path: "auth/:authType",
  },
  ForgotPasswordPage: {
    getPath() {
      return `/forgot-password`;
    },
    path: "forgot-password",
  },
  ResetPasswordPage: {
    getPath() {
      return `/reset-password`;
    },
    path: "reset-password",
  },
  MealPlansPage: {
    getPath() {
      return `/meal-planners`;
    },
    path: "meal-planners",
  },
  MealPlanPage: {
    getPath(mealPlanId: string) {
      return `/meal-planners/${mealPlanId}`;
    },
    path: "meal-planners/:mealPlanId",
  },
  AssistantPage: {
    getPath() {
      return `/assistant`;
    },
    path: "assistant",
  },
  MessagesPage: {
    getPath() {
      return `/messages`;
    },
    path: "messages",
  },
  MessageThreadPage: {
    getPath(otherUserId: string) {
      return `/messages/${otherUserId}`;
    },
    path: "messages/:otherUserId",
  },
  EditRecipePage: {
    getPath(recipeId: string) {
      return `/edit-recipe/${recipeId}`;
    },
    path: "edit-recipe/:recipeId",
  },
  RecipePage: {
    getPath(recipeId: string) {
      return `/recipe/${recipeId}`;
    },
    path: "recipe/:recipeId",
  },
  RecipePageCook: {
    getPath(recipeId: string) {
      return `/recipe/${recipeId}/cook`;
    },
    path: "recipe/:recipeId/cook",
  },
  RecipeVersionsPage: {
    getPath(recipeId: string) {
      return `/recipe/${recipeId}/versions`;
    },
    path: "recipe/:recipeId/versions",
  },
  RecipeVersionPage: {
    getPath(recipeId: string, versionId: string) {
      return `/recipe/${recipeId}/versions/${versionId}`;
    },
    path: "recipe/:recipeId/versions/:versionId",
  },
  DiscoverPage: {
    getPath(filters?: { categories?: string[] }) {
      let url = `/discover`;
      if (filters?.categories?.length) {
        url += `?categories=${filters.categories
          .map((category) => encodeURIComponent(category))
          .join(",")}`;
      }
      return url;
    },
    path: "discover",
  },
  DiscoverRecipePage: {
    getPath(discoverRecipeId: string) {
      return `/discover/${discoverRecipeId}`;
    },
    path: "discover/:discoverRecipeId",
  },
  PublishDiscoverRecipePage: {
    getPath(recipeId: string) {
      return `/recipe/${recipeId}/publish`;
    },
    path: "recipe/:recipeId/publish",
  },
  EditDiscoverRecipePage: {
    getPath(discoverRecipeId: string) {
      return `/discover/${discoverRecipeId}/edit`;
    },
    path: "discover/:discoverRecipeId/edit",
  },
  DiscoverRecipePageCook: {
    getPath(discoverRecipeId: string) {
      return `/discover/${discoverRecipeId}/cook`;
    },
    path: "discover/:discoverRecipeId/cook",
  },
  SettingsPage: {
    getPath() {
      return `/settings`;
    },
    path: "settings",
  },
  AccountPage: {
    getPath() {
      return `/settings/account`;
    },
    path: "settings/account",
  },
  MyProfilePage: {
    getPath() {
      return `/people/my-profile`;
    },
    path: "people/my-profile",
  },
  ProfilePage: {
    getPath(handle: string) {
      return `/people/${handle}`;
    },
    path: "people/:handle",
  },
  PeoplePage: {
    getPath() {
      return `/people`;
    },
    path: "people",
  },
  SharingPage: {
    getPath() {
      return `/people/sharing`;
    },
    path: "people/sharing",
  },
  BlockedUsersPage: {
    getPath() {
      return `/people/blocked-users`;
    },
    path: "people/blocked-users",
  },
  ExportPage: {
    getPath() {
      return `/settings/export`;
    },
    path: "settings/export",
  },
  JobsPage: {
    getPath() {
      return `/settings/jobs`;
    },
    path: "settings/jobs",
  },
  ServerSettingsPage: {
    getPath() {
      return `/settings/server`;
    },
    path: "settings/server",
  },
  ConnectedAppsPage: {
    getPath() {
      return `/settings/connected-apps`;
    },
    path: "settings/connected-apps",
  },
  OAuthAuthorizePage: {
    getPath(uid: string) {
      return `/oauth/authorize/${uid}`;
    },
    path: "oauth/authorize/:uid",
  },
  OAuthErrorPage: {
    getPath() {
      return `/oauth/error`;
    },
    path: "oauth/error",
  },
  ToolsPage: {
    getPath() {
      return `/tools`;
    },
    path: "tools",
  },
  MorePage: {
    getPath() {
      return `/more`;
    },
    path: "more",
  },
  CookbookGeneratorPage: {
    getPath() {
      return `/tools/cookbook`;
    },
    path: "tools/cookbook",
  },
  NutritionCalculatorPage: {
    getPath() {
      return `/tools/nutrition`;
    },
    path: "tools/nutrition",
  },
  MeasurementConverterPage: {
    getPath() {
      return `/tools/conversions`;
    },
    path: "tools/conversions",
  },
  CookingTemperaturesPage: {
    getPath() {
      return `/tools/cooking-temperatures`;
    },
    path: "tools/cooking-temperatures",
  },
  PanBakewareConverterPage: {
    getPath() {
      return `/tools/pan-bakeware-converter`;
    },
    path: "tools/pan-bakeware-converter",
  },
  SearchByIngredientsPage: {
    getPath() {
      return `/tools/search-by-ingredients`;
    },
    path: "tools/search-by-ingredients",
  },
  ImportPage: {
    getPath() {
      return `/settings/import`;
    },
    path: "settings/import",
  },
  ImportLivingcookbookPage: {
    getPath() {
      return `/settings/import/livingcookbook`;
    },
    path: "settings/import/livingcookbook",
  },
  ImportPaprikaPage: {
    getPath() {
      return `/settings/import/paprika`;
    },
    path: "settings/import/paprika",
  },
  ImportMelaPage: {
    getPath() {
      return `/settings/import/mela`;
    },
    path: "settings/import/mela",
  },
  ImportCroutonPage: {
    getPath() {
      return `/settings/import/crouton`;
    },
    path: "settings/import/crouton",
  },
  ImportCookbookManagerComPage: {
    getPath() {
      return `/settings/import/cookbookmanagercom`;
    },
    path: "settings/import/cookbookmanagercom",
  },
  ImportFlavorishPage: {
    getPath() {
      return `/settings/import/flavorish`;
    },
    path: "settings/import/flavorish",
  },
  ImportJSONLDPage: {
    getPath() {
      return `/settings/import/json-ld`;
    },
    path: "settings/import/json-ld",
  },
  ImportCookmatePage: {
    getPath() {
      return `/settings/import/cookmate`;
    },
    path: "settings/import/cookmate",
  },
  ImportCopymethatPage: {
    getPath() {
      return `/settings/import/copymethat`;
    },
    path: "settings/import/copymethat",
  },
  ImportRecipeKeeperPage: {
    getPath() {
      return `/settings/import/recipe-keeper`;
    },
    path: "settings/import/recipe-keeper",
  },
  ImportPepperplatePage: {
    getPath() {
      return `/settings/import/pepperplate`;
    },
    path: "settings/import/pepperplate",
  },
  ImportTextfilesPage: {
    getPath() {
      return `/settings/import/textfiles`;
    },
    path: "settings/import/textfiles",
  },
  ImportEnexPage: {
    getPath() {
      return `/settings/import/enex`;
    },
    path: "settings/import/enex",
  },
  ImportUrlsPage: {
    getPath() {
      return `/settings/import/urls`;
    },
    path: "settings/import/urls",
  },
  ImportCSVPage: {
    getPath() {
      return `/settings/import/csv`;
    },
    path: "settings/import/csv",
  },
  ImportPDFsPage: {
    getPath() {
      return `/settings/import/pdfs`;
    },
    path: "settings/import/pdfs",
  },
  ImportImagesPage: {
    getPath() {
      return `/settings/import/images`;
    },
    path: "settings/import/images",
  },
  ShoppingListsPage: {
    getPath() {
      return `/shopping-lists`;
    },
    path: "shopping-lists",
  },
  ShoppingListPage: {
    getPath(shoppingListId: string) {
      return `/shopping-lists/${shoppingListId}`;
    },
    path: "shopping-lists/:shoppingListId",
  },
};

// This can be used for fallback when a non-localized language is requested
// and we only have localized versions
const defaultLocality = {
  en: SupportedLanguages.EN_US,
  it: SupportedLanguages.IT_IT,
  de: SupportedLanguages.DE_DE,
  uk: SupportedLanguages.UK_UA,
  he: SupportedLanguages.HE,
  es: SupportedLanguages.ES_ES,
  fr: SupportedLanguages.FR_FR,
  ru: SupportedLanguages.RU_RU,
  hu: SupportedLanguages.HU_HU,
  da: SupportedLanguages.DA_DK,
  zh: SupportedLanguages.ZH_CN,
  pt: SupportedLanguages.PT_PT,
  nl: SupportedLanguages.NL,
  pl: SupportedLanguages.PL,
  ja: SupportedLanguages.JA,
  lt: SupportedLanguages.LT,
  eu: SupportedLanguages.EU,
  el: SupportedLanguages.EL,
  fi: SupportedLanguages.FI,
  sv: SupportedLanguages.SV,
  ro: SupportedLanguages.RO,
  cs: SupportedLanguages.CS,
  ar: SupportedLanguages.AR_SA,
  hi: SupportedLanguages.HI,
  ko: SupportedLanguages.KO,
  nb: SupportedLanguages.NB_NO,
  tr: SupportedLanguages.TR,
  si: SupportedLanguages.SI,
  "zh-tw": SupportedLanguages.ZH_HANT,
  "zh-hk": SupportedLanguages.ZH_HANT,
  "zh-mo": SupportedLanguages.ZH_HANT,
};

const rtlLanguages = [SupportedLanguages.HE, SupportedLanguages.AR_SA];

@Injectable({
  providedIn: "root",
})
export class UtilService {
  private translate = inject(TranslateService);
  private events = inject(EventService);

  memoizedFormattedDates: Map<string, string> = new Map();

  private appTheme = AppTheme.Default;
  private prefersDarkQuery = window.matchMedia("(prefers-color-scheme: dark)");

  constructor() {
    setInterval(() => {
      this.memoizedFormattedDates.clear();
    }, 1000 * 60);

    this.prefersDarkQuery.addEventListener("change", () => {
      this.updateIonPalette();
    });
  }

  getCurrentLocale(): string {
    return this.translate.getCurrentLang() ?? SupportedLanguages.EN_US;
  }

  formatMonthName(date: Date): string {
    return date.toLocaleString(this.getCurrentLocale(), { month: "long" });
  }

  formatMonthYear(date: Date): string {
    return date.toLocaleDateString(this.getCurrentLocale(), {
      month: "long",
      year: "numeric",
    });
  }

  getAppBrowserLang(): string {
    const isSupported = (
      lang: string | undefined,
    ): lang is SupportedLanguages => {
      return Object.values(SupportedLanguages).some((el) => el === lang);
    };

    // Navigator language can be in the form 'en', or 'en-us' for any given language
    const navLang = window.navigator.language.toLowerCase();
    const navLangNoRegion = navLang.split("-")[0];
    const lookup = (key: string) =>
      key in defaultLocality
        ? defaultLocality[key as keyof typeof defaultLocality]
        : undefined;

    // We always prefer to return the exact language the navigator requested if we have it
    if (isSupported(navLang)) return navLang;

    // Look for a region-specific default mapping (e.g. zh-tw -> zh-hant)
    const regionDefault = lookup(navLang);
    if (isSupported(regionDefault)) return regionDefault;

    // Look for a language with no locality ('en')
    if (isSupported(navLangNoRegion)) return navLangNoRegion;

    // Look for a language with a locality we have a 'default locality' mapping for as a last resort
    const baseDefault = lookup(navLangNoRegion);
    if (isSupported(baseDefault)) return baseDefault;

    return SupportedLanguages.EN_US;
  }

  setHtmlBrowserLang(lang: string) {
    document.documentElement.lang = lang;
    if (rtlLanguages.includes(lang as SupportedLanguages)) {
      document.documentElement.dir = "rtl";
    } else {
      document.documentElement.dir = "ltr";
    }
  }

  setFontSize(fontSize: SupportedFontSize) {
    if (window.document.documentElement.style.fontSize === fontSize) return;

    window.document.documentElement.style.fontSize = fontSize;
    this.events.publish(EventName.ApplicationFontSizeChanged);
  }

  setAppTheme(theme: AppTheme) {
    const bodyClasses = document.body.className.replace(/theme-\S*/, "");
    document.body.className = `${bodyClasses} theme-${theme}`;

    this.appTheme = theme;
    this.updateIonPalette();
  }

  private updateIonPalette() {
    const isDark =
      this.appTheme === AppTheme.Dark ||
      this.appTheme === AppTheme.Black ||
      this.appTheme === AppTheme.Midnight ||
      (this.appTheme === AppTheme.Default && this.prefersDarkQuery.matches);

    document.documentElement.classList.toggle("ion-palette-dark", isDark);
    this.updateThemeColor();
  }

  private updateThemeColor() {
    if (!USE_IOS_MODE) return;

    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    const backgroundColor = getComputedStyle(document.body)
      .getPropertyValue("--ion-background-color")
      .trim();
    if (themeColorMeta && backgroundColor) {
      themeColorMeta.setAttribute("content", backgroundColor);
    }
  }

  getToken(): string | null {
    return localStorage.getItem("token");
  }

  isLoggedIn(): boolean {
    return !!this.getToken();
  }

  getTokenQuery(): string {
    if (this.isLoggedIn()) return `?token=${this.getToken()}`;
    return `?false=false`;
  }

  generatePrintShoppingListURL(
    shoppingListId: string,
    options: {
      groupSimilar: boolean;
      groupCategories: boolean;
      sortBy?: string;
      preferredLanguage?: string;
      today?: string;
      printToken?: string;
    },
  ) {
    let query = `?version=${getAppVersion()}&print=true`;

    if (options.printToken) query += `&printToken=${options.printToken}`;
    if (options.groupSimilar) query += "&groupSimilar=true";
    if (options.groupCategories) query += "&groupCategories=true";
    if (options.preferredLanguage)
      query += `&preferredLanguage=${options.preferredLanguage}`;
    if (options.sortBy) query += `&sortBy=${options.sortBy}`;
    if (options.today) query += `&today=${options.today}`;

    return `${serverConfig.apiBase}print/shoppingList/${shoppingListId}${query}`;
  }

  generatePrintMealPlanURL(
    mealPlanId: string,
    options: {
      viewType: string;
      calendarMonth?: number;
      calendarYear?: number;
      startOfWeek?: string;
      preferredLanguage?: string;
      today?: string;
      printToken?: string;
    },
  ) {
    let query = `?version=${getAppVersion()}&print=true`;

    if (options.printToken) query += `&printToken=${options.printToken}`;
    query += `&viewType=${options.viewType}`;
    if (options.calendarMonth !== undefined)
      query += `&calendarMonth=${options.calendarMonth}`;
    if (options.calendarYear !== undefined)
      query += `&calendarYear=${options.calendarYear}`;
    if (options.startOfWeek) query += `&startOfWeek=${options.startOfWeek}`;
    if (options.preferredLanguage)
      query += `&preferredLanguage=${options.preferredLanguage}`;
    if (options.today) query += `&today=${options.today}`;

    return `${serverConfig.apiBase}print/mealPlan/${mealPlanId}${query}`;
  }

  generateRecipeTemplateURL(
    recipeId: string,
    modifiers: RecipeTemplateModifiers,
  ): string {
    modifiers = { version: (window as any).version, ...modifiers };
    const modifierQuery = Object.entries(modifiers)
      .filter(([_, value]) => value)
      .map(([key, value]) => `${key}=${value}`)
      .join("&");

    const url = `${serverConfig.apiBase}print/recipe/${recipeId}?${modifierQuery}`;

    return url;
  }

  formatDate(
    date: string | number | Date,
    options: { now?: boolean; times?: boolean } = {},
  ): string {
    const memoKey =
      this.getCurrentLocale() + date.toString() + options.now + options.times;
    const memoizedValue = this.memoizedFormattedDates.get(memoKey);
    if (memoizedValue) return memoizedValue;

    const calculatedValue = this._formatDate(date, options);

    this.memoizedFormattedDates.set(memoKey, calculatedValue);
    return calculatedValue;
  }

  private _formatDate(
    date: string | number | Date,
    options: { now?: boolean; times?: boolean } = {},
  ): string {
    options = options || {};

    const aFewMomentsAgoAfter = new Date();
    aFewMomentsAgoAfter.setMinutes(aFewMomentsAgoAfter.getMinutes() - 2);

    const todayAfter = new Date();
    todayAfter.setHours(0);
    todayAfter.setMinutes(0);
    todayAfter.setSeconds(0);
    todayAfter.setMilliseconds(0);

    const todayBefore = new Date(todayAfter);
    todayBefore.setDate(todayBefore.getDate() + 1);

    const thisWeekAfter = new Date();
    thisWeekAfter.setDate(thisWeekAfter.getDate() - 7);

    const toFormat = dayjs(date).toDate();

    if (options.now && aFewMomentsAgoAfter < toFormat) {
      const justNow = this.translate.instant("services.util.justNow");
      if (justNow) return justNow;
    }

    const isToday = todayAfter <= toFormat && toFormat < todayBefore;

    if (!options.times && isToday) {
      const today = this.translate.instant("services.util.today");
      if (today) return today;
    }

    if (options.times && isToday) {
      return toFormat.toLocaleString(this.getCurrentLocale(), {
        hour: "numeric",
        minute: "numeric",
      });
    }

    if (options.times && thisWeekAfter < toFormat) {
      return toFormat.toLocaleString(this.getCurrentLocale(), {
        weekday: "long",
        hour: "numeric",
        minute: "numeric",
      });
    }

    if (!options.times && thisWeekAfter < toFormat) {
      return toFormat.toLocaleString(this.getCurrentLocale(), {
        weekday: "long",
      });
    }

    if (!options.times) {
      return toFormat.toLocaleString(this.getCurrentLocale(), {
        month: "numeric",
        day: "numeric",
        year: "numeric",
      });
    } else {
      return toFormat.toLocaleString(this.getCurrentLocale(), {
        hour: "numeric",
        minute: "numeric",
        month: "numeric",
        day: "numeric",
        year: "numeric",
      });
    }
  }

  buildPublicRoutePath(routePath: string) {
    // Only the hosted donation flow reaches this (self-host redirects to
    // recipesage.com to donate), so native always resolves to the hosted origin.
    const origin =
      Capacitor.isNativePlatform() || getIsElectron()
        ? PUBLIC_WEB_ORIGIN
        : window.location.origin;
    return `${origin}/app/${routePath}`;
  }

  truncate(str: String, maxLength: number) {
    const ellipsis = "...";
    const trueMaxLength = maxLength - ellipsis.length;

    if (str.length <= trueMaxLength) return str;
    return `${str.substring(0, trueMaxLength)}${ellipsis}`;
  }

  openRecipe(
    navCtrl: NavController,
    recipeId: string,
    event?: MouseEvent | KeyboardEvent,
  ) {
    this.navigateForwardOrOpenWindow(
      navCtrl,
      RouteMap.RecipePage.getPath(recipeId),
      event,
    );
  }

  navigateForwardOrOpenWindow(
    navCtrl: NavController,
    path: string,
    event?: MouseEvent | KeyboardEvent,
  ) {
    if (event && (event.metaKey || event.ctrlKey)) {
      window.open(`/app${path}`);
      return;
    }
    navCtrl.navigateForward(path);
  }
}
