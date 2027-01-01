import {
  Component,
  inject,
  OnDestroy,
  ChangeDetectionStrategy,
  effect,
  untracked,
} from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { TranslateService } from "@ngx-translate/core";
import * as Sentry from "@sentry/browser";
import {
  NavController,
  AlertController,
  PopoverController,
  type SearchbarCustomEvent,
} from "@ionic/angular";
import { Datasource, UiScrollModule } from "ngx-ui-scroll";

import { WebsocketService } from "../../services/websocket.service";
import { EventName, EventService } from "../../services/event.service";
import { RouteMap, UtilService } from "../../services/util.service";

import { PreferencesService } from "../../services/preferences.service";
import {
  MyRecipesIncludeFriendsOptions,
  MyRecipesPreferenceKey,
  GlobalPreferenceKey,
  isRtlText,
  SEARCH_TERM_LENGTH_LIMIT,
} from "@recipesage/util/shared";
import { HomePopoverPage } from "../home-popover/home-popover.page";
import { HomeSearchFilterPopoverPage } from "../home-search-popover/home-search-filter-popover.page";
import { ServerActionsService } from "../../services/server-actions.service";
import { CookingToolbarService } from "../../services/cooking-toolbar.service";
import { NativeTabBarService } from "../../services/native-tab-bar.service";
import { SharingModalsService } from "../../services/sharing/sharing-modals.service";
import type { ShareableItem } from "../../utils/sharing/ShareableItem";
import type {
  LabelSummary,
  NutritionFilter,
  RecipeSummaryLite,
  UserPublic,
} from "@recipesage/prisma";
import { countActiveNutritionRanges } from "../../utils/nutritionFilter";
import { maybeRequestPersistentStorage } from "../../utils/persistentStorage";
import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";
import { createBusyState } from "../../utils/createBusyState";
import { createRecipeSearch } from "../../utils/createRecipeSearch";
import { updateScrollerItems } from "../../utils/updateScrollerItems";
import { IS_NATIVE_IOS } from "../../utils/isNativeIOS";
import { LogoIconComponent } from "../../components/logo-icon/logo-icon.component";
import { NullStateComponent } from "../../components/null-state/null-state.component";
import { LoadErrorComponent } from "../../components/load-error/load-error.component";
import { getOwnerNameIfOtherUser } from "../../utils/getOwnerNameIfOtherUser";
import { getProfilePath } from "../../utils/getProfilePath";
import { getScrollbarWidth } from "../../utils/getScrollbarWidth";
import { RecipeListItemComponent } from "../../components/recipe-list-item/recipe-list-item.component";
import { RatingComponent } from "../../components/rating/rating.component";
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonMenuButton,
  IonBackButton,
  IonButton,
  IonIcon,
  IonTitle,
  IonContent,
  IonSearchbar,
  IonBadge,
  IonLabel,
  IonFab,
  IonFabButton,
  IonSpinner,
} from "@ionic/angular";
import {
  addOutline,
  chevronDown,
  chevronForward,
  closeOutline,
  downloadOutline,
  funnelOutline,
  mailOpenOutline,
  optionsOutline,
  pricetagOutline,
  searchOutline,
  shareSocialOutline,
  trashOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";

const TILE_WIDTH = 200;
const TILE_PADD = 20;
const MOBILE_TWO_COLUMN_MIN_WIDTH = 375;
const TWO_COLUMN_TILE_GUTTER = 32;
const RESIZE_DEBOUNCE_MS = 150;
const COLLAPSED_LABEL_CHIP_GROUPS_LOCALSTORAGE_KEY =
  "myRecipes.collapsedLabelChipGroups";

class RecipesNotLoadedError extends Error {}

@Component({
  standalone: true,
  selector: "page-home",
  templateUrl: "home.page.html",
  styleUrls: ["home.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    LogoIconComponent,
    NullStateComponent,
    LoadErrorComponent,
    RecipeListItemComponent,
    RatingComponent,
    UiScrollModule,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonMenuButton,
    IonBackButton,
    IonButton,
    IonIcon,
    IonTitle,
    IonContent,
    IonSearchbar,
    IonBadge,
    IonLabel,
    IonFab,
    IonFabButton,
    IonSpinner,
  ],
})
export class HomePage implements OnDestroy {
  private navCtrl = inject(NavController);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private events = inject(EventService);
  private translate = inject(TranslateService);
  private popoverCtrl = inject(PopoverController);
  private alertCtrl = inject(AlertController);
  private preferencesService = inject(PreferencesService);
  private websocketService = inject(WebsocketService);
  private serverActionsService = inject(ServerActionsService);
  private utilService = inject(UtilService);
  private cookingToolbarService = inject(CookingToolbarService);
  private nativeTabBarService = inject(NativeTabBarService);
  private sharingModalsService = inject(SharingModalsService);

  isNativeIOS = IS_NATIVE_IOS;

  defaultBackHref: string = RouteMap.PeoplePage.getPath();
  aboutHref: string = RouteMap.AboutPage.getPath();
  showBack: boolean = false;

  labels: LabelSummary[] = [];
  labelChipGroups: { title: string; labels: LabelSummary[] }[] = [];
  shouldShowLabelChipGroupTitles = false;
  collapsedLabelChipGroups = this.loadCollapsedLabelChipGroups();
  selectedLabels: string[] = [];

  recipes: RecipeSummaryLite[] = [];
  recipeFetchBuffer = 100;
  fetchPerPage = 50;
  totalRecipeCount?: number;
  inFlightFetches = new Map<number, Promise<void>>();

  loading = true;
  hasLoadFailed = false;
  labelingSelectedRecipes = createBusyState();
  deletingSelectedRecipes = createBusyState();
  selectedRecipesById = new Map<string, RecipeSummaryLite>();
  selectionMode = false;

  searchText = "";
  private recipeSearch = createRecipeSearch(this.serverActionsService.recipes);
  private sharedWithMeQuery =
    this.serverActionsService.recipeShares.getRecipeSharesAsSignal(
      { direction: "sharedWithMe" },
      {
        "*": () => {},
      },
      { lazy: true },
    );
  readonly searchTermMaxLength = SEARCH_TERM_LENGTH_LIMIT;

  folder: "main" | "inbox" = "main";

  preferences = this.preferencesService.preferences;
  preferenceKeys = MyRecipesPreferenceKey;

  private loadedIncludeFriends?: MyRecipesIncludeFriendsOptions;
  reloadPending = true;
  recipeLoadGeneration = 0;

  userId?: string;

  private meQuery = this.serverActionsService.users.getMeAsSignal({
    401: () => {},
  });
  myProfile = this.meQuery.value;
  otherUserProfile?: UserPublic;

  ratingFilter: (number | null)[] = [];
  nutritionFilter: NutritionFilter = {};

  tileColCount: number = 1;
  tileWidth = TILE_WIDTH;

  datasource = new Datasource<RecipeSummaryLite | RecipeSummaryLite[]>({
    get: async (index: number, count: number) => {
      const isTiled =
        this.preferences[MyRecipesPreferenceKey.ViewType] === "tiles";
      if (isTiled) {
        index = index * this.tileColCount;
        count = count * this.tileColCount;
      }

      await this.fetchMoreRecipes(index + count);
      this.fetchMoreRecipes(index + count + this.recipeFetchBuffer).catch(
        () => {},
      );

      const recipes = this.recipes.slice(index, index + count);

      if (isTiled) {
        const recipeGroups = [];
        const groupCount = recipes.length / this.tileColCount;

        for (let i = 0; i < groupCount; i++) {
          const recipeIdx = i * this.tileColCount;
          recipeGroups.push(
            recipes.slice(recipeIdx, recipeIdx + this.tileColCount),
          );
        }

        return recipeGroups;
      }

      return recipes;
    },
    settings: {
      minIndex: 0,
      startIndex: 0,
      bufferSize: 5,
      padding: 0.5,
    },
  });

  constructor() {
    addIcons({
      addOutline,
      chevronDown,
      chevronForward,
      closeOutline,
      downloadOutline,
      funnelOutline,
      mailOpenOutline,
      optionsOutline,
      pricetagOutline,
      searchOutline,
      shareSocialOutline,
      trashOutline,
    });

    effect(() => {
      const recipes = this.recipeSearch.recipes();
      const isLoading = this.recipeSearch.isLoading();
      const hasFailed = this.recipeSearch.hasFailed();
      if (!recipes) return;

      untracked(() => this.showSearchResults(recipes, isLoading, hasFailed));
    });

    this.applyRouteParams();
    if (this.router.getCurrentNavigation()?.extras.state?.showBack) {
      this.showBack = true;
    }

    this.websocketService.on("messages:new", this.onWSEvent);
    this.websocketService.on("recipeshares:updated", this.setReloadPending);
    this.websocketService.on("friendships:updated", this.setReloadPending);
    this.events.subscribe(
      [
        EventName.RecipeCreated,
        EventName.RecipeUpdated,
        EventName.RecipeDeleted,
        EventName.LabelCreated,
        EventName.LabelUpdated,
        EventName.LabelDeleted,
        EventName.ApplicationOfflineModeChanged,
      ],
      this.setReloadPending,
    );
    this.events.subscribe(
      EventName.ImportPepperplateComplete,
      this.onImportComplete,
    );
  }

  ngOnDestroy() {
    this.websocketService.off("messages:new", this.onWSEvent);
    this.websocketService.off("recipeshares:updated", this.setReloadPending);
    this.websocketService.off("friendships:updated", this.setReloadPending);
    this.events.unsubscribe(
      [
        EventName.RecipeCreated,
        EventName.RecipeUpdated,
        EventName.RecipeDeleted,
        EventName.LabelCreated,
        EventName.LabelUpdated,
        EventName.LabelDeleted,
        EventName.ApplicationOfflineModeChanged,
      ],
      this.setReloadPending,
    );
    this.events.unsubscribe(
      EventName.ImportPepperplateComplete,
      this.onImportComplete,
    );
  }

  ionViewWillEnter() {
    window.addEventListener("resize", this.onWindowResize);
    this.events.subscribe(
      [
        EventName.ApplicationSplitPaneChanged,
        EventName.ApplicationVerticalBarInsetChanged,
        EventName.ApplicationFontSizeChanged,
      ],
      this.updateLayout,
    );
    this.updateLayout();

    this.clearSelectedRecipes();

    const snapshotFolder =
      (this.route.snapshot.paramMap.get("folder") as "main" | "inbox") ||
      "main";
    const snapshotUserId =
      this.route.snapshot.queryParamMap.get("userId") || undefined;
    const snapshotLabels = (
      this.route.snapshot.queryParamMap.get("labels") || ""
    )
      .split(",")
      .filter((e) => e);

    const paramsChanged =
      snapshotFolder !== this.folder ||
      snapshotUserId !== this.userId ||
      snapshotLabels.join(",") !== this.selectedLabels.join(",");

    if (paramsChanged) {
      this.applyRouteParams();
      this.reloadPending = true;
    }

    const includeFriends =
      this.preferences[MyRecipesPreferenceKey.IncludeFriends];
    if (this.reloadPending || includeFriends !== this.loadedIncludeFriends) {
      this.resetAndLoadAll(true);
    }
  }

  ionViewWillLeave() {
    window.removeEventListener("resize", this.onWindowResize);
    this.events.unsubscribe(
      [
        EventName.ApplicationSplitPaneChanged,
        EventName.ApplicationVerticalBarInsetChanged,
        EventName.ApplicationFontSizeChanged,
      ],
      this.updateLayout,
    );
    clearTimeout(this.resizeTimeout);
  }

  private resizeTimeout: NodeJS.Timeout | undefined;
  private onWindowResize = () => {
    clearTimeout(this.resizeTimeout);
    this.resizeTimeout = setTimeout(this.updateLayout, RESIZE_DEBOUNCE_MS);
  };

  onWSEvent = (data: Record<string, string>) => {
    if (data.recipe && this.folder === "inbox") {
      this.resetAndLoadRecipes();
    }
  };

  onImportComplete = () => {
    this.resetAndLoadAll(true);
  };

  setReloadPending = () => {
    this.reloadPending = true;
  };

  private applyRouteParams() {
    this.folder =
      (this.route.snapshot.paramMap.get("folder") as "main" | "inbox") ||
      "main";
    this.selectedLabels = (
      this.route.snapshot.queryParamMap.get("labels") || ""
    )
      .split(",")
      .filter((e) => e);
    this.userId = this.route.snapshot.queryParamMap.get("userId") || undefined;

    this.otherUserProfile = undefined;
    this.showBack = !!this.userId;
    this.defaultBackHref = RouteMap.PeoplePage.getPath();

    if (this.userId) {
      const expectedUserId = this.userId;
      this.serverActionsService.users
        .getUserProfilesById(
          {
            ids: [expectedUserId],
          },
          {
            0: () => {},
          },
        )
        .then((profileResponse) => {
          // Guard against stale pageload
          if (this.userId !== expectedUserId) return;

          const userProfile = profileResponse?.at(0);
          if (!userProfile) return;
          this.otherUserProfile = userProfile;
          this.defaultBackHref = getProfilePath(userProfile);
        });
    }
  }

  private lastLayoutPageWidth?: number;
  private lastLayoutFontSize?: string;

  updateLayout = () => {
    const isSidebarEnabled =
      this.preferences[GlobalPreferenceKey.EnableSplitPane];
    const isSidebarOpen = window.innerWidth >= 1200;
    const sidebarWidth = isSidebarEnabled && isSidebarOpen ? 300 : 0;
    const homePageWidth =
      window.innerWidth -
      sidebarWidth -
      this.nativeTabBarService.getHorizontalContentInset();
    const minimumColumnCount =
      homePageWidth >= MOBILE_TWO_COLUMN_MIN_WIDTH ? 2 : 1;
    const tileColCount = Math.max(
      Math.floor(homePageWidth / (TILE_WIDTH + TILE_PADD)),
      minimumColumnCount,
    );

    const tileWidth =
      tileColCount === 2
        ? Math.min(
            TILE_WIDTH,
            Math.floor(
              (homePageWidth - getScrollbarWidth() - TWO_COLUMN_TILE_GUTTER) /
                2,
            ),
          )
        : TILE_WIDTH;
    const fontSize = getComputedStyle(document.documentElement).fontSize;

    if (
      tileColCount === this.tileColCount &&
      tileWidth === this.tileWidth &&
      homePageWidth === this.lastLayoutPageWidth &&
      fontSize === this.lastLayoutFontSize
    ) {
      return;
    }

    const previousTileColCount = this.tileColCount;
    this.tileColCount = tileColCount;
    this.tileWidth = tileWidth;
    this.lastLayoutPageWidth = homePageWidth;
    this.lastLayoutFontSize = fontSize;

    const firstVisibleIndex = this.datasource.adapter.firstVisible.$index ?? 0;
    const isTiled =
      this.preferences[MyRecipesPreferenceKey.ViewType] === "tiles";
    this.datasource.settings!.startIndex = isTiled
      ? Math.floor((firstVisibleIndex * previousTileColCount) / tileColCount)
      : firstVisibleIndex;
    this.datasource.adapter.reset();
  };

  async fetchMoreRecipes(target: number) {
    if (this.searchText) return;
    if (this.totalRecipeCount === undefined) return;

    const limit = Math.min(target, this.totalRecipeCount);
    const promises: Promise<void>[] = [];
    for (let offset = 0; offset < limit; offset += this.fetchPerPage) {
      if (this.recipes[offset] === undefined) {
        promises.push(this.loadRecipes(offset));
      }
    }

    await Promise.all(promises);
  }

  async resetAndLoadAll(
    scrollToLastPosition?: boolean,
  ): Promise<[void, void] | void> {
    this.reloadPending = false;

    // Load labels & recipes in parallel if user hasn't selected labels that need to be verified for existence
    // Or if we're loading someone elses collection (in which case we can't verify)
    if (this.selectedLabels.length === 0 || this.userId) {
      return Promise.all([
        this.resetAndLoadLabels(),
        this.resetAndLoadRecipes(scrollToLastPosition),
      ]);
    }

    return this.resetAndLoadLabels().then(() => {
      const labelNames = new Set(this.labels.map((e) => e.title));

      const previousLabels = this.selectedLabels;
      this.selectedLabels = this.selectedLabels.filter(
        (e) => labelNames.has(e) || e === "unlabeled",
      );
      if (this.selectedLabels.length !== previousLabels.length) {
        this.syncFiltersToUrl();
      }

      return this.resetAndLoadRecipes(scrollToLastPosition);
    });
  }

  resetAndLoadLabels() {
    this.setLabels([]);
    return this.loadLabels();
  }

  private setLabels(labels: LabelSummary[]) {
    this.labels = labels.sort((a, b) => a.title.localeCompare(b.title));

    const labelsByGroupTitle = new Map<string, LabelSummary[]>();
    for (const label of this.labels) {
      const groupTitle = label.labelGroup?.title ?? "";
      const groupLabels = labelsByGroupTitle.get(groupTitle) ?? [];
      groupLabels.push(label);
      labelsByGroupTitle.set(groupTitle, groupLabels);
    }

    this.labelChipGroups = Array.from(
      labelsByGroupTitle,
      ([title, groupLabels]) => ({ title, labels: groupLabels }),
    ).sort((a, b) => a.title.localeCompare(b.title));
    this.shouldShowLabelChipGroupTitles = this.labels.some(
      (label) => label.labelGroup,
    );
  }

  isLabelChipGroupCollapsed(groupTitle: string) {
    return (
      this.shouldShowLabelChipGroupTitles &&
      this.collapsedLabelChipGroups.includes(groupTitle)
    );
  }

  toggleLabelChipGroup(groupTitle: string) {
    this.collapsedLabelChipGroups = this.collapsedLabelChipGroups.includes(
      groupTitle,
    )
      ? this.collapsedLabelChipGroups.filter((title) => title !== groupTitle)
      : [...this.collapsedLabelChipGroups, groupTitle];

    try {
      localStorage.setItem(
        COLLAPSED_LABEL_CHIP_GROUPS_LOCALSTORAGE_KEY,
        JSON.stringify(this.collapsedLabelChipGroups),
      );
    } catch (e) {
      console.error(e);
    }

    this.resetScrollerAfterLabelChipsRender();
  }

  private resetScrollerAfterLabelChipsRender() {
    const settings = this.datasource.settings;
    if (!settings || !this.recipes.length) return;

    setTimeout(() => {
      settings.startIndex = this.datasource.adapter.firstVisible.$index ?? 0;
      this.datasource.adapter.reset();
    });
  }

  private loadCollapsedLabelChipGroups(): string[] {
    try {
      const serialized = localStorage.getItem(
        COLLAPSED_LABEL_CHIP_GROUPS_LOCALSTORAGE_KEY,
      );
      const collapsedGroups: unknown = serialized ? JSON.parse(serialized) : [];

      return Array.isArray(collapsedGroups)
        ? collapsedGroups.filter((title) => typeof title === "string")
        : [];
    } catch (e) {
      console.error(e);
      return [];
    }
  }

  async resetAndLoadRecipes(scrollToLastPosition?: boolean) {
    const generation = ++this.recipeLoadGeneration;
    this.loadedIncludeFriends =
      this.preferences[MyRecipesPreferenceKey.IncludeFriends];
    this.loading = true;
    this.hasLoadFailed = false;

    if (this.searchText) {
      this.recipes = this.recipes.filter((recipe) => recipe);
      this.setScrollerStartIndex(scrollToLastPosition);
      this.recipeSearch.search(this.getSearchInput());
      return;
    }

    this.recipeSearch.clear();
    this.resetRecipes();

    try {
      await this._resetAndLoadRecipes(scrollToLastPosition);

      if (
        this.recipeLoadGeneration === generation &&
        this.utilService.isLoggedIn() &&
        !this.userId &&
        this.folder === "main" &&
        this.totalRecipeCount
      ) {
        maybeRequestPersistentStorage();
      }

      if (
        this.recipeLoadGeneration === generation &&
        !this.recipes.length &&
        this.utilService.isLoggedIn()
      ) {
        this.sharedWithMeQuery.refresh();
      }
    } catch (e) {
      if (this.recipeLoadGeneration === generation) {
        this.hasLoadFailed = true;
      }
      if (!(e instanceof RecipesNotLoadedError)) Sentry.captureException(e);
    } finally {
      if (this.recipeLoadGeneration === generation) {
        this.loading = false;
      }
    }
  }

  async _resetAndLoadRecipes(scrollToLastPosition?: boolean) {
    const generation = this.recipeLoadGeneration;

    await this.loadRecipes(0);

    if (this.recipeLoadGeneration !== generation) return;

    this.setScrollerStartIndex(scrollToLastPosition);
    await this.datasource.adapter.reset();
  }

  private setScrollerStartIndex(scrollToLastPosition?: boolean) {
    const startIndex = scrollToLastPosition
      ? (this.datasource.adapter.firstVisible.$index ?? 0)
      : 0;
    this.datasource.settings!.startIndex = startIndex;
  }

  resetRecipes() {
    this.datasource.settings!.startIndex = 0;
    this.recipes = [];
    this.totalRecipeCount = undefined;
    this.inFlightFetches.clear();
  }

  private isIncludingFriendsRecipes(isSearching: boolean) {
    if (this.userId || this.folder !== "main") return false;

    return isSearching
      ? this.preferencesService.includesFriendsRecipesWhenSearching
      : this.preferencesService.includesFriendsRecipesWhenBrowsing;
  }

  get isMissingFriendsRecipes() {
    return (
      !!this.sharedWithMeQuery.value()?.sharedWithMe.length &&
      !this.userId &&
      this.folder === "main" &&
      !this.isIncludingFriendsRecipes(!!this.searchText)
    );
  }

  searchFriendsRecipes() {
    this.preferences[MyRecipesPreferenceKey.IncludeFriends] =
      this.preferences[MyRecipesPreferenceKey.IncludeFriends] ===
      MyRecipesIncludeFriendsOptions.Browse
        ? MyRecipesIncludeFriendsOptions.Yes
        : MyRecipesIncludeFriendsOptions.Search;
    this.preferencesService.save();
    this.resetAndLoadRecipes();
  }

  showFriendsRecipes() {
    this.preferences[MyRecipesPreferenceKey.IncludeFriends] =
      MyRecipesIncludeFriendsOptions.Yes;
    this.preferencesService.save();
    this.resetAndLoadRecipes();
  }

  loadRecipes(offset: number): Promise<void> {
    const existing = this.inFlightFetches.get(offset);
    if (existing) return existing;

    const promise = this.doLoadRecipes(offset).finally(() => {
      if (this.inFlightFetches.get(offset) === promise) {
        this.inFlightFetches.delete(offset);
      }
    });
    this.inFlightFetches.set(offset, promise);
    return promise;
  }

  async doLoadRecipes(offset: number) {
    const generation = this.recipeLoadGeneration;

    const sortPreference = this.preferences[MyRecipesPreferenceKey.SortBy];

    const result = await this.serverActionsService.recipes.getRecipes(
      {
        folder: this.folder,
        orderBy: sortPreference.replace("-", "") as
          "title" | "createdAt" | "updatedAt",
        orderDirection: sortPreference.startsWith("-") ? "desc" : "asc",
        offset,
        limit: this.fetchPerPage,
        labels: this.selectedLabels.length ? this.selectedLabels : undefined,
        labelIntersection:
          this.preferences[MyRecipesPreferenceKey.EnableLabelIntersection],
        includeAllFriends: this.isIncludingFriendsRecipes(false),
        ratings: this.ratingFilter.length ? this.ratingFilter : undefined,
        nutritionFilter: this.activeNutritionFilter(),
        userIds: this.userId ? [this.userId] : undefined,
      },
      {
        0: () => {},
      },
    );

    if (this.recipeLoadGeneration !== generation) return;
    if (!result) throw new RecipesNotLoadedError();

    this.totalRecipeCount = result.totalCount;
    for (let i = 0; i < result.recipes.length; i++) {
      this.recipes[offset + i] = result.recipes[i];
    }
  }

  async loadLabels() {
    if (this.userId) {
      const response = await this.serverActionsService.labels.getLabelsByUserId(
        {
          userIds: [this.userId],
        },
        {
          0: () => {},
          401: () => {},
        },
      );
      if (!response) return;

      this.setLabels(response);
    } else {
      const response = await this.serverActionsService.labels.getLabels({
        401: () => {},
      });
      if (!response) return;

      this.setLabels(response);
    }
  }

  toggleLabel(labelTitle: string) {
    const labelIdx = this.selectedLabels.indexOf(labelTitle);
    labelIdx > -1
      ? this.selectedLabels.splice(labelIdx, 1)
      : this.selectedLabels.push(labelTitle);
    this.syncFiltersToUrl();
    this.resetAndLoadRecipes();
  }

  private syncFiltersToUrl() {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        labels: this.selectedLabels.length
          ? this.selectedLabels.join(",")
          : null,
      },
      queryParamsHandling: "merge",
      replaceUrl: true,
    });
  }

  openRecipe(recipe: RecipeSummaryLite, event?: MouseEvent | KeyboardEvent) {
    this.utilService.openRecipe(this.navCtrl, recipe.id, event);
  }

  async presentPopover(event: Event) {
    const popover = await this.popoverCtrl.create({
      component: HomePopoverPage,
      componentProps: {
        guestMode: !!this.userId,
      },
      event,
    });

    popover.onDidDismiss().then(({ data }) => {
      if (!data) return;

      if (data.selectionMode) this.selectionMode = true;
      if (data.refreshSearch) this.resetAndLoadRecipes();
    });

    popover.present();
  }

  newRecipe() {
    this.navCtrl.navigateForward(RouteMap.EditRecipePage.getPath("new"));
  }

  onSearchInput(event: SearchbarCustomEvent) {
    this.search(event.detail.value ?? "");
  }

  searchFieldEnter(event: any) {
    this.search(event.target.value);
    this.recipeSearch.submit();
    event.target.blur();
  }

  async search(text: string) {
    const searchText = text.trim();
    if (searchText === this.searchText) return;

    this.searchText = searchText;
    await this.resetAndLoadRecipes();
  }

  private getSearchInput() {
    return {
      searchTerm: this.searchText,
      folder: this.folder,
      labels: this.selectedLabels.length ? this.selectedLabels : undefined,
      labelIntersection:
        this.preferences[MyRecipesPreferenceKey.EnableLabelIntersection],
      includeAllFriends: this.isIncludingFriendsRecipes(true),
      ratings: this.ratingFilter.length ? this.ratingFilter : undefined,
      nutritionFilter: this.activeNutritionFilter(),
      userIds: this.userId ? [this.userId] : undefined,
    };
  }

  private showSearchResults(
    recipes: RecipeSummaryLite[],
    isLoading: boolean,
    hasFailed: boolean,
  ) {
    this.loading = isLoading;
    this.hasLoadFailed = hasFailed;

    if (recipes !== this.recipes) {
      const isExtended =
        this.recipes.length > 0 &&
        this.recipes.every((recipe, i) => recipe.id === recipes[i]?.id);
      this.recipes = recipes;

      if (isExtended) {
        updateScrollerItems({
          adapter: this.datasource.adapter,
          items: recipes,
          itemsPerRow:
            this.preferences[MyRecipesPreferenceKey.ViewType] === "tiles"
              ? this.tileColCount
              : undefined,
          isCurrent: () => this.recipes === recipes,
        });
      } else {
        this.datasource.adapter.reset();
      }
    }

    const isEmpty = !isLoading && !hasFailed && !recipes.length;
    if (isEmpty && this.utilService.isLoggedIn()) {
      this.sharedWithMeQuery.refresh();
    }
  }

  selectRecipe(recipe: RecipeSummaryLite) {
    if (this.selectedRecipesById.has(recipe.id)) {
      this.selectedRecipesById.delete(recipe.id);
    } else {
      this.selectedRecipesById.set(recipe.id, recipe);
    }
  }

  private get selectedRecipes() {
    return [...this.selectedRecipesById.values()];
  }

  private get selectedRecipeIds() {
    return [...this.selectedRecipesById.keys()];
  }

  clearSelectedRecipes() {
    this.selectionMode = false;
    this.selectedRecipesById.clear();
  }

  isRtlText(text: string, firstWordOnly = false): boolean {
    return isRtlText(text, firstWordOnly);
  }

  private async blockedBySelectedRecipesFromOtherUsers(): Promise<boolean> {
    const myProfileValue = this.myProfile();
    if (!myProfileValue) return false;

    const fromOtherUsers = this.selectedRecipes.filter(
      (recipe) => recipe.userId !== myProfileValue.id,
    );
    if (!fromOtherUsers.length) return false;

    const recipeNames = fromOtherUsers.map((recipe) => recipe.title).join(", ");
    const header = await this.translate
      .get("pages.home.selectionNotOwned.header")
      .toPromise();
    const message = await this.translate
      .get("pages.home.selectionNotOwned.message", { recipeNames })
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const deselect = await this.translate
      .get("pages.home.selectionNotOwned.deselect")
      .toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        { text: cancel, role: "cancel" },
        { text: deselect, role: "deselect" },
      ],
    });
    await alert.present();

    const { role } = await alert.onDidDismiss();
    if (role !== "deselect") return true;

    for (const recipe of fromOtherUsers) {
      this.selectedRecipesById.delete(recipe.id);
    }
    return !this.selectedRecipesById.size;
  }

  async shareSelectedRecipes() {
    if (!this.selectedRecipesById.size) return;
    if (await this.blockedBySelectedRecipesFromOtherUsers()) return;

    const content = this.selectedRecipes.map((recipe): ShareableItem => ({
      type: "RECIPE",
      id: recipe.id,
      title: recipe.title,
    }));
    const isShared = await this.sharingModalsService.openShareWithFriends({
      content,
    });
    if (isShared) this.clearSelectedRecipes();
  }

  private async presentCannotLabelAlert() {
    const header = await this.translate
      .get("pages.home.cannotLabelRecipes.header")
      .toPromise();
    const message = await this.translate
      .get("pages.home.cannotLabelRecipes.message")
      .toPromise();
    const okay = await this.translate.get("generic.okay").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [{ text: okay }],
    });
    alert.present();
  }

  async addLabelToSelectedRecipes() {
    if (!this.selectedRecipesById.size) return;

    const header = await this.translate
      .get("pages.home.addLabel.header")
      .toPromise();
    const message = await this.translate
      .get("pages.home.addLabel.message")
      .toPromise();
    const placeholder = await this.translate
      .get("pages.home.addLabel.placeholder")
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const save = await this.translate.get("generic.save").toPromise();

    const prompt = await this.alertCtrl.create({
      header,
      message,
      inputs: [
        {
          name: "labelName",
          placeholder,
        },
      ],
      buttons: [
        {
          text: cancel,
        },
        {
          text: save,
          role: "confirm",
        },
      ],
    });
    await prompt.present();

    const { data, role } = await prompt.onDidDismiss<{
      values: { labelName: string };
    }>();
    if (role !== "confirm" || !data) return;
    if (!this.selectedRecipesById.size) return;

    const labelName = data.values.labelName;
    await this.labelingSelectedRecipes.run(async () => {
      const response = await this.serverActionsService.labels.upsertLabel(
        {
          title: labelName.toLowerCase(),
          addToRecipeIds: this.selectedRecipeIds,
        },
        {
          403: () => this.presentCannotLabelAlert(),
        },
      );
      if (!response) return;
      await this.resetAndLoadAll();
    });
  }

  async exportSelectedRecipes() {
    if (!this.selectedRecipesById.size) return;
    if (await this.blockedBySelectedRecipesFromOtherUsers()) return;

    const header = await this.translate
      .get("pages.home.exportSelected.header")
      .toPromise();
    const message = await this.translate
      .get("pages.home.exportSelected.message")
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const pdfFormat = await this.translate
      .get("pages.home.exportSelected.pdf")
      .toPromise();
    const textFormat = await this.translate
      .get("pages.home.exportSelected.text")
      .toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: cancel,
          role: "cancel",
          handler: () => {},
        },
        {
          text: pdfFormat,
          handler: () => {
            this.startExport(this.selectedRecipeIds, "pdf");
          },
        },
        {
          text: textFormat,
          handler: () => {
            this.startExport(this.selectedRecipeIds, "txt");
          },
        },
      ],
    });
    await alert.present();
    await alert.onDidDismiss();
  }

  async startExport(recipeIds: string[], format: "txt" | "pdf" | "jsonld") {
    if (!recipeIds.length) return;

    const result = await this.serverActionsService.jobs.startExportJob({
      format,
      recipeIds,
    });

    if (!result) return;

    const header = await this.translate
      .get("pages.home.exportSelected.processing.header")
      .toPromise();
    const message = await this.translate
      .get("pages.home.exportSelected.processing.message")
      .toPromise();
    const dismiss = await this.translate.get("generic.close").toPromise();
    const view = await this.translate
      .get("pages.home.exportSelected.processing.view")
      .toPromise();

    const processingAlert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: dismiss,
          role: "cancel",
        },
        {
          text: view,
          handler: async () => {
            this.navCtrl.navigateForward(RouteMap.ExportPage.getPath());
          },
        },
      ],
    });
    await processingAlert.present();
  }

  async deleteSelectedRecipes() {
    if (!this.selectedRecipesById.size) return;
    if (await this.blockedBySelectedRecipesFromOtherUsers()) return;

    const recipeNames = this.selectedRecipes
      .map((recipe) => recipe.title)
      .join(", ");
    const recipeShares = await this.deletingSelectedRecipes.run(() =>
      this.serverActionsService.recipeShares.getRecipeShares({
        direction: "sharedByMe",
      }),
    );
    if (!recipeShares) return;

    const header = await this.translate
      .get("pages.home.deleteSelected.header")
      .toPromise();
    const message = recipeShares.sharedByMe.length
      ? await this.translate
          .get("pages.home.deleteSelected.messageShared", { recipeNames })
          .toPromise()
      : await this.translate
          .get("pages.home.deleteSelected.message", { recipeNames })
          .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const del = await this.translate.get("generic.delete").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: cancel,
          role: "cancel",
          handler: () => {},
        },
        {
          text: del,
          role: "destructive",
          cssClass: "alertDanger",
        },
      ],
    });
    await alert.present();

    const { role } = await alert.onDidDismiss();
    if (role !== "destructive") return;
    if (!this.selectedRecipesById.size) return;

    await this.deletingSelectedRecipes.run(async () => {
      const response =
        await this.serverActionsService.recipes.deleteRecipesByIds({
          ids: this.selectedRecipeIds,
        });
      if (!response) return;
      for (const id of this.selectedRecipeIds) {
        this.cookingToolbarService.unpinRecipe(id);
      }
      this.clearSelectedRecipes();
      await this.resetAndLoadAll();
    });
  }

  getCardClass(recipe: RecipeSummaryLite) {
    return {
      selected: this.selectedRecipesById.has(recipe.id),

      // The following should be generic to all recipes listed for height consistency
      showImage: this.preferences[this.preferenceKeys.ShowImages],
      showDescription:
        this.preferences[this.preferenceKeys.ShowRecipeDescription],
      showSource: this.preferences[this.preferenceKeys.ShowSource],
      showFromUser: this.folder === "inbox",
      showLabels: this.preferences[this.preferenceKeys.ShowLabels],
      showRating: this.preferences[this.preferenceKeys.ShowRating],
    };
  }

  getLabelList(recipe: RecipeSummaryLite) {
    return recipe.recipeLabels
      .map((recipeLabel) => recipeLabel.label.title)
      .join(", ");
  }

  getOwnerNameIfOtherUser(recipe: RecipeSummaryLite): string | undefined {
    return this.userId
      ? undefined
      : getOwnerNameIfOtherUser(recipe, this.myProfile()?.id);
  }

  getShouldShowLabelChips() {
    return (
      this.labels.length &&
      !this.userId &&
      this.preferences[this.preferenceKeys.ShowLabelChips] &&
      this.folder === "main"
    );
  }

  async showSearchFilter(event: Event) {
    const modal = await this.popoverCtrl.create({
      event,
      component: HomeSearchFilterPopoverPage,
      componentProps: {
        contextUserId: this.myProfile()?.id || null,
        guestMode: !!this.userId,
        labels: this.labels,
        selectedLabels: this.selectedLabels,
        ratingFilter: this.ratingFilter,
        nutritionFilter: this.nutritionFilter,
      },
    });

    await modal.present();
    const { data } = await modal.onDidDismiss();

    if (!data) return;

    if (data.selectedLabels) this.selectedLabels = data.selectedLabels;
    if (data.ratingFilter) this.ratingFilter = data.ratingFilter;
    if (data.nutritionFilter) this.nutritionFilter = data.nutritionFilter;
    this.syncFiltersToUrl();
    if (data.refreshSearch) this.resetAndLoadAll();
  }

  get hasActiveNutritionFilter(): boolean {
    return countActiveNutritionRanges(this.nutritionFilter) > 0;
  }

  private activeNutritionFilter(): NutritionFilter | undefined {
    return this.hasActiveNutritionFilter ? this.nutritionFilter : undefined;
  }
}
