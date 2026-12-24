import {
  Component,
  inject,
  ChangeDetectionStrategy,
  OnDestroy,
  effect,
} from "@angular/core";
import { ActivatedRoute } from "@angular/router";
import {
  NavController,
  AlertController,
  ToastController,
  ModalController,
  PopoverController,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import dayjs from "dayjs";

import { linkifyHtml } from "../../../utils/linkify";
import { CookingToolbarService } from "../../../services/cooking-toolbar.service";
import { UtilService, RouteMap } from "../../../services/util.service";
import { EventName, EventService } from "../../../services/event.service";
import { WebsocketService } from "../../../services/websocket.service";
import { EndedRecipeShareService } from "../../../services/ended-recipe-share.service";
import { WakeLockService } from "../../../services/wakelock.service";
import { FullscreenService } from "../../../services/fullscreen.service";
import { PreferencesService } from "../../../services/preferences.service";
import {
  RecipeDetailsPreferenceKey,
  ParsedInstruction,
  ParsedIngredient,
  ParsedNote,
  decodeBasicHtmlEntities,
  parseIngredients,
  inferRecipeNotation,
  applyDecimalNotation,
  type DecimalNotation,
  parseInstructions,
  parseNotes,
} from "@recipesage/util/shared";
import { RecipeCompletionTrackerService } from "../../../services/recipe-completion-tracker.service";
import { TimerService } from "../../../services/timer.service";
import { getClickedInstructionTimer } from "../../../utils/getClickedInstructionTimer";
import { StartTimerComponent } from "../../../modals/start-timer/start-timer.component";

import { AddRecipeToShoppingListModalPage } from "../add-recipe-to-shopping-list-modal/add-recipe-to-shopping-list-modal.page";
import { AddRecipeToMealPlanModalPage } from "../add-recipe-to-meal-plan-modal/add-recipe-to-meal-plan-modal.page";
import { PrintRecipeModalPage } from "../print-recipe-modal/print-recipe-modal.page";
import {
  RecipeDetailsPopoverPage,
  type RecipeDetailsPopoverActionTypes,
  type RecipeDetailsPopoverStayOpenAction,
} from "../recipe-details-popover/recipe-details-popover.page";
import {
  ShareModalPage,
  type ShareMethod,
} from "../../share-modal/share-modal.page";
import { AuthPage } from "../../auth/auth.page";
import { ImageViewerComponent } from "../../../modals/image-viewer/image-viewer.component";
import {
  ScaleRecipeComponent,
  type UnitSystem,
} from "../../../modals/scale-recipe/scale-recipe.component";
import { System } from "@recipesage/unitz-ts";
import type { RecipeSummary, RecipeSummaryLite } from "@recipesage/prisma";
import type { RouterOutputs } from "../../../services/server-actions/actions-base";
import type { ErrorHandlers } from "../../../services/http-error-handler.service";
import { ServerActionsService } from "../../../services/server-actions.service";
import { Title } from "@angular/platform-browser";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { createBusyState } from "../../../utils/createBusyState";
import { formatNameList } from "../../../utils/formatNameList";
import { getPersonPath } from "../../../utils/getPersonPath";
import { RatingComponent } from "../../../components/rating/rating.component";
import { IngredientsInstructionsLayoutComponent } from "../../../components/ingredients-instructions-layout/ingredients-instructions-layout.component";
import { RecipeNutritionComponent } from "../../../components/recipe-nutrition/recipe-nutrition.component";
import { NullStateComponent } from "../../../components/null-state/null-state.component";
import { LoadErrorComponent } from "../../../components/load-error/load-error.component";
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonBackButton,
  IonTitle,
  IonButton,
  IonIcon,
  IonContent,
  IonItem,
  IonThumbnail,
  IonLabel,
  IonGrid,
  IonRow,
  IonCol,
  IonAvatar,
  IonChip,
  IonSpinner,
} from "@ionic/angular";
import {
  alertCircleOutline,
  bookOutline,
  calendarOutline,
  cloudDownloadOutline,
  copyOutline,
  createOutline,
  documentTextOutline,
  flashlightOutline,
  linkOutline,
  listOutline,
  optionsOutline,
  peopleOutline,
  pinOutline,
  pricetagOutline,
  printOutline,
  shareOutline,
  trashOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";
import { resolveStorageLocation } from "../../../utils/resolveStorageLocation";

@Component({
  standalone: true,
  selector: "page-recipe",
  templateUrl: "recipe.page.html",
  styleUrls: ["recipe.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    RatingComponent,
    IngredientsInstructionsLayoutComponent,
    RecipeNutritionComponent,
    NullStateComponent,
    LoadErrorComponent,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonTitle,
    IonButton,
    IonIcon,
    IonContent,
    IonItem,
    IonThumbnail,
    IonLabel,
    IonGrid,
    IonRow,
    IonCol,
    IonAvatar,
    IonChip,
    IonSpinner,
  ],
})
export class RecipePage implements OnDestroy {
  private navCtrl = inject(NavController);
  private alertCtrl = inject(AlertController);
  private toastCtrl = inject(ToastController);
  private modalCtrl = inject(ModalController);
  private popoverCtrl = inject(PopoverController);
  private preferencesService = inject(PreferencesService);
  private wakeLockService = inject(WakeLockService);
  private fullscreenService = inject(FullscreenService);
  private recipeCompletionTrackerService = inject(
    RecipeCompletionTrackerService,
  );
  private route = inject(ActivatedRoute);
  utilService = inject(UtilService);
  cookingToolbarService = inject(CookingToolbarService);
  private translate = inject(TranslateService);
  private serverActionsService = inject(ServerActionsService);
  private titleService = inject(Title);
  private events = inject(EventService);
  private websocketService = inject(WebsocketService);
  private endedRecipeShareService = inject(EndedRecipeShareService);
  timerService = inject(TimerService);

  defaultBackHref: string = RouteMap.HomePage.getPath("main");

  wakeLockRequest: null | {
    release: () => void;
  } = null;

  recipeId: string = (() => {
    const recipeId = this.route.snapshot.paramMap.get("recipeId");
    if (!recipeId) {
      this.navCtrl.navigateBack(this.defaultBackHref);
      throw new Error("No recipeId was provided");
    }
    return recipeId;
  })();
  private meQuery = this.serverActionsService.users.getMeAsSignal({
    401: () => {},
  });
  me = this.meQuery.value;
  private recipeQuery = this.serverActionsService.recipes.getRecipeAsSignal(
    {
      id: this.recipeId,
    },
    {
      404: () => {},
    },
  );
  recipeStatus = this.recipeQuery.status;
  recipe: RouterOutputs["recipes"]["getRecipe"] | null = null;
  private isActive = false;
  private isLeaving = false;
  private wasSharedWithMe = false;
  sharedWithNames = "";
  deleting = createBusyState();
  cloning = createBusyState();
  movingToFolder = createBusyState();
  recipeLinkUrl = "";
  similarRecipes: RecipeSummaryLite[] = [];
  linkedRecipes: Array<{
    id: string;
    title: string;
    recipeImages: Array<{ image: { location: string } }>;
  }> = [];
  ingredients?: ParsedIngredient[];
  instructions?: ParsedInstruction[];
  notes?: ParsedNote[];
  scale: string = "1";
  decimalNotationMode: DecimalNotation = ".";
  unitSystem: UnitSystem = "original";

  labelGroupIds: string[] = [];
  labelGroupById: Record<
    string,
    NonNullable<RecipeSummary["recipeLabels"][0]["label"]["labelGroup"]>
  > = {};

  ratingVisual = new Array<string>(5).fill("star-outline");

  isLoggedIn: boolean = !!localStorage.getItem("token");

  constructor() {
    addIcons({
      alertCircleOutline,
      bookOutline,
      calendarOutline,
      cloudDownloadOutline,
      copyOutline,
      createOutline,
      documentTextOutline,
      flashlightOutline,
      linkOutline,
      listOutline,
      optionsOutline,
      peopleOutline,
      pinOutline,
      pricetagOutline,
      printOutline,
      shareOutline,
      trashOutline,
    });
    this.updateIsLoggedIn();
    effect(() => {
      const recipe = this.recipeQuery.value();
      if (!recipe) {
        this.recipe = null;
        return;
      }
      this.processRecipe(recipe);
    });
    this.events.subscribe(EventName.RecipeUpdated, this.onRecipeUpdated);
    this.websocketService.on("recipeshares:updated", this.onSharingUpdated);
    this.websocketService.on("friendships:updated", this.onSharingUpdated);
  }

  ngOnDestroy() {
    this.events.unsubscribe(EventName.RecipeUpdated, this.onRecipeUpdated);
    this.websocketService.off("recipeshares:updated", this.onSharingUpdated);
    this.websocketService.off("friendships:updated", this.onSharingUpdated);
  }

  private onSharingUpdated = () => {
    if (!this.isActive) return;

    this.recipeQuery.refresh();
    this.loadSharedWithNames();
  };

  private onRecipeUpdated = () => {
    if (this.isActive) {
      this.recipeQuery.refresh();
      return;
    }
    this.recipe = null;
  };

  ionViewWillEnter() {
    this.isActive = true;

    this.scale = this.recipeCompletionTrackerService.getRecipeScale(
      this.recipeId,
    );
    this.unitSystem = this.recipeCompletionTrackerService.getRecipeUnitSystem(
      this.recipeId,
    );
    this.applyScale();

    this.load();

    this.setupWakeLock();
  }

  ionViewWillLeave() {
    this.isActive = false;
    this.releaseWakeLock();
  }

  updateIsLoggedIn() {
    this.isLoggedIn = !!localStorage.getItem("token");
  }

  async load() {
    return Promise.all([
      this.recipeQuery.refresh().then(() => {
        const recipe = this.recipeQuery.value();
        if (!this.recipe && recipe) {
          this.processRecipe(recipe);
        }
      }),
      this._loadSimilarRecipes(),
      this.loadSharedWithNames(),
    ]);
  }

  private async loadSharedWithNames() {
    if (!this.isLoggedIn) return;

    const sharedWithNames = await this.fetchSharedWithNames({
      "*": () => {},
    });
    if (sharedWithNames !== undefined) this.sharedWithNames = sharedWithNames;
  }

  private async fetchSharedWithNames(errorHandlers?: ErrorHandlers) {
    const recipients =
      await this.serverActionsService.recipeShares.getRecipeShareRecipients(
        {
          recipeId: this.recipeId,
        },
        errorHandlers,
      );
    if (!recipients) return undefined;

    return formatNameList(
      recipients
        .filter((recipient) => !recipient.hasNotAcceptedFriendRequest)
        .map((recipient) => recipient.user.name),
      this.utilService.getCurrentLocale(),
    );
  }

  private leaveUnsharedRecipe(ownerName: string) {
    if (this.isLeaving) return;
    this.isLeaving = true;

    this.cookingToolbarService.unpinRecipe(this.recipeId);
    this.navCtrl.navigateRoot(this.defaultBackHref, { replaceUrl: true });
    this.endedRecipeShareService.presentAlert(ownerName);
  }

  private processRecipe(recipe: RouterOutputs["recipes"]["getRecipe"]) {
    if (this.wasSharedWithMe && recipe.accessLevel === "none") {
      if (!this.isActive) {
        this.recipe = null;
        return;
      }
      this.leaveUnsharedRecipe(recipe.user.name);
      return;
    }
    this.wasSharedWithMe =
      recipe.accessLevel === "viewer" || recipe.accessLevel === "editor";

    this.recipe = recipe;
    this.linkedRecipes =
      "recipeLinks" in recipe
        ? recipe.recipeLinks.map((link) => link.linkedRecipe)
        : [];

    this.translate
      .get("generic.labeledPageTitle", {
        title: recipe.title,
      })
      .toPromise()
      .then((title) => this.titleService.setTitle(title));

    const url = recipe.url?.trim() || "";
    const isAlreadyNavigable =
      /^[a-z][a-z0-9+.-]*:\/\//i.test(url) ||
      /^(mailto|tel):/i.test(url) ||
      url.startsWith("//");
    this.recipeLinkUrl = !url || isAlreadyNavigable ? url : `http://${url}`;

    this.labelGroupById = {};
    const groupIdsSet = new Set<string>();
    for (const recipeLabel of recipe.recipeLabels) {
      const labelGroup = recipeLabel.label.labelGroup;
      if (labelGroup) {
        groupIdsSet.add(labelGroup.id);
        this.labelGroupById[labelGroup.id] = labelGroup;
      }
    }
    this.labelGroupIds = Array.from(groupIdsSet).sort((a, b) =>
      this.labelGroupById[a].title.localeCompare(this.labelGroupById[b].title),
    );

    this.applyScale();

    this.updateRatingVisual();
  }

  recipeLabelsForGroupId(labelGroupId: string | null) {
    if (!this.recipe) return [];

    return this.recipe.recipeLabels
      .filter((recipeLabel) => recipeLabel.label.labelGroupId === labelGroupId)
      .sort((a, b) => a.label.title.localeCompare(b.label.title));
  }

  get isOwner() {
    return !!this.recipe && this.recipe.userId === this.me()?.id;
  }

  get isSharedWithMe() {
    return (
      this.recipe?.accessLevel === "viewer" ||
      this.recipe?.accessLevel === "editor"
    );
  }

  get hasOwnLabels() {
    return this.isOwner || this.isSharedWithMe;
  }

  openOwner() {
    if (!this.recipe) return;

    this.navCtrl.navigateForward(getPersonPath(this.recipe.user));
  }

  openLabel(labelTitle: string) {
    if (!this.hasOwnLabels) return;

    this.navCtrl.navigateForward(
      RouteMap.HomePage.getPath("main", { selectedLabels: [labelTitle] }),
      {
        state: {
          showBack: true,
        },
      },
    );
  }

  async _loadSimilarRecipes() {
    if (!this.isLoggedIn) return;

    const response = await this.serverActionsService.recipes.getSimilarRecipes({
      recipeIds: [this.recipeId],
    });
    if (!response) return;

    for (const el of response) {
      el.recipeImages = el.recipeImages.sort((a, b) => {
        return a.order - b.order;
      });
    }
    this.similarRecipes = response;
  }

  updateRatingVisual() {
    if (!this.recipe) return;

    this.ratingVisual = new Array<string>(5)
      .fill("star", 0, this.recipe.rating || 0)
      .fill("star-outline", this.recipe.rating || 0, 5);
  }

  async presentPopover(event: Event) {
    if (!this.recipe) return;

    const popover = await this.popoverCtrl.create({
      component: RecipeDetailsPopoverPage,
      componentProps: {
        recipe: this.recipe,
        accessLevel: this.recipe.accessLevel,
        me: this.me(),
        isLoggedIn: this.isLoggedIn,
        runAction: (action: RecipeDetailsPopoverStayOpenAction) =>
          this.runPopoverAction(action),
      },
      event,
    });

    await popover.present();

    const { data } = await popover.onWillDismiss<{
      action?: RecipeDetailsPopoverActionTypes;
    }>();
    if (!data || !data.action) return;
    const action = data.action;
    switch (action) {
      case "updateWakeLock":
        const wlEnabled =
          this.preferencesService.preferences[
            RecipeDetailsPreferenceKey.EnableWakeLock
          ];
        return wlEnabled ? this.setupWakeLock() : this.releaseWakeLock();
      case "enterCookMode":
        return this.enterCookMode();
      case "newTimer":
        return this.openNewTimer();
      case "addToShoppingList":
        return this.addRecipeToShoppingList();
      case "addToMealPlan":
        return this.addRecipeToMealPlan();
      case "share":
        return this.shareRecipe();
      case "print":
        return this.printRecipe();
      case "unpin":
        return this.unpinRecipe();
      case "pin":
        return this.pinRecipe();
      case "edit":
        return this.editRecipe();
      case "versionHistory":
        return this.openVersionHistory();
      case "authAndClone":
        return this.authAndClone();
      case "publishToDiscover":
        return this.publishToDiscover();
      default:
        const exhaustiveCheck: never = action;
        throw new Error(`Unhandled action case: ${exhaustiveCheck}`);
    }
  }

  private async runPopoverAction(action: RecipeDetailsPopoverStayOpenAction) {
    switch (action) {
      case "clone":
        return this.cloneRecipe();
      case "moveToMain":
        return this.moveToFolder("main");
      case "delete":
        return this.deleteRecipe();
      case "setLastMadeToday":
        return this.setLastMadeToday();
      default:
        const exhaustiveCheck: never = action;
        throw new Error(`Unhandled action case: ${exhaustiveCheck}`);
    }
  }

  async instructionClicked(
    event: Event,
    instruction: ParsedInstruction,
    idx: number,
  ) {
    if (instruction.isHeader) return;

    const timer = getClickedInstructionTimer(event, instruction);
    if (timer) {
      const modal = await this.modalCtrl.create({
        component: StartTimerComponent,
        componentProps: {
          durationSeconds: timer.seconds,
          stepNumber: instruction.count,
          recipeTitle: this.recipe?.title,
        },
        cssClass: "startTimerModal",
      });
      modal.present();
      return;
    }

    this.recipeCompletionTrackerService.toggleInstructionComplete(
      this.recipeId,
      idx,
    );
  }

  async openNewTimer() {
    const modal = await this.modalCtrl.create({
      component: StartTimerComponent,
      componentProps: {
        durationSeconds: 0,
        recipeTitle: this.recipe?.title,
      },
      cssClass: "startTimerModal",
    });
    modal.present();
  }

  ingredientClicked(_: Event, ingredient: ParsedIngredient, idx: number) {
    if (ingredient.isHeader) return;

    this.recipeCompletionTrackerService.toggleIngredientComplete(
      this.recipeId,
      idx,
    );
  }

  getInstructionComplete(idx: number) {
    return this.recipeCompletionTrackerService.getInstructionComplete(
      this.recipeId,
      idx,
    );
  }

  getIngredientComplete(idx: number) {
    return this.recipeCompletionTrackerService.getIngredientComplete(
      this.recipeId,
      idx,
    );
  }

  async changeScale() {
    const modal = await this.modalCtrl.create({
      component: ScaleRecipeComponent,
      componentProps: {
        scale: this.scale.toString(),
        unitSystem: this.unitSystem,
        yieldText: this.recipe?.yield ?? null,
        ingredients: this.ingredients ?? [],
        decimalNotationMode: this.decimalNotationMode,
      },
      cssClass: "scaleRecipeModal",
    });

    await modal.present();
    const { data } = await modal.onDidDismiss();

    if (!data) return;

    if (data.scale) {
      this.scale = data.scale;
      this.recipeCompletionTrackerService.setRecipeScale(
        this.recipeId,
        this.scale,
      );
    }
    if (data.unitSystem) {
      this.unitSystem = data.unitSystem;
      this.recipeCompletionTrackerService.setRecipeUnitSystem(
        this.recipeId,
        this.unitSystem,
      );
    }
    this.applyScale();
  }

  get scaleDisplay(): string {
    return applyDecimalNotation(this.scale, this.decimalNotationMode);
  }

  applyScale() {
    if (!this.recipe) return;

    const targetSystem =
      this.unitSystem === "metric"
        ? System.METRIC
        : this.unitSystem === "imperial"
          ? System.US
          : undefined;

    const decimalNotationMode = inferRecipeNotation(
      this.recipe,
      this.utilService.getCurrentLocale(),
    );
    this.decimalNotationMode = decimalNotationMode;

    this.ingredients = parseIngredients(this.recipe.ingredients, this.scale, {
      targetSystem,
      decimalNotationMode,
    });
    this.instructions = parseInstructions(
      this.recipe.instructions,
      this.scale,
      {
        targetSystem,
        decimalNotationMode,
        images: this.getInlineImageRefs(),
        detectTimers: this.timerService.isSupported,
      },
    );
    if (this.recipe.notes && this.recipe.notes.length > 0) {
      this.notes = parseNotes(this.recipe.notes, this.scale, {
        targetSystem,
        decimalNotationMode,
        images: this.getInlineImageRefs(),
      }).map((note) => ({
        ...note,
        htmlContent: linkifyHtml(note.htmlContent),
      }));
    } else {
      this.notes = undefined;
    }
  }

  private getInlineImageRefs(): { url: string }[] {
    if (!this.recipe) return [];
    return [...this.recipe.recipeImages]
      .sort((a, b) => a.order - b.order)
      .map((ri) => ({ url: resolveStorageLocation(ri.image.location) }));
  }

  editRecipe() {
    this.navCtrl.navigateForward(
      RouteMap.EditRecipePage.getPath(this.recipeId),
    );
  }

  openVersionHistory() {
    this.navCtrl.navigateForward(
      RouteMap.RecipeVersionsPage.getPath(this.recipeId),
    );
  }

  async publishToDiscover() {
    if (!this.recipe) return;

    if (this.recipe.source?.trim() || this.recipe.url?.trim()) {
      const header = await this.translate
        .get("pages.publishDiscoverRecipe.ineligible.header")
        .toPromise();
      const message = await this.translate
        .get("pages.publishDiscoverRecipe.ineligible.message")
        .toPromise();
      const okay = await this.translate.get("generic.okay").toPromise();

      const alert = await this.alertCtrl.create({
        header,
        message,
        buttons: [
          {
            text: okay,
            role: "cancel",
          },
        ],
      });
      alert.present();
      return;
    }

    this.navCtrl.navigateForward(
      RouteMap.PublishDiscoverRecipePage.getPath(this.recipe.id),
    );
  }

  deleteRecipe() {
    return this.deleting.run(() => this.confirmAndDeleteRecipe());
  }

  private async confirmAndDeleteRecipe() {
    const names = await this.fetchSharedWithNames();
    if (names === undefined) return;

    const header = await this.translate
      .get("pages.recipeDetails.delete.header")
      .toPromise();
    const message = names
      ? await this.translate
          .get("pages.recipeDetails.delete.messageShared", { names })
          .toPromise()
      : await this.translate
          .get("pages.recipeDetails.delete.message")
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

    await this._deleteRecipe();
  }

  private async _deleteRecipe() {
    if (!this.recipe) return;

    const response = await this.serverActionsService.recipes.deleteRecipe({
      id: this.recipe.id,
    });
    if (!response) return;

    this.cookingToolbarService.unpinRecipe(this.recipe.id);

    this.navCtrl.navigateRoot(RouteMap.HomePage.getPath(this.recipe.folder));
  }

  async setLastMadeToday() {
    if (!this.recipe) return;

    const lastMadeAt = dayjs().format("YYYY-MM-DD");

    const response = await this.serverActionsService.recipes.updateRecipe({
      id: this.recipe.id,
      lastMadeAt,
    });
    if (!response) return;

    this.recipe.lastMadeAt = lastMadeAt;
    const message = await this.translate
      .get("pages.recipeDetails.lastMadeAtUpdated")
      .toPromise();
    const toast = await this.toastCtrl.create({
      message,
      duration: 2000,
    });
    toast.present();
  }

  async addRecipeToShoppingList() {
    const modal = await this.modalCtrl.create({
      component: AddRecipeToShoppingListModalPage,
      componentProps: {
        recipes: [this.recipe],
        scale: this.scale,
        unitSystem: this.unitSystem,
      },
    });

    modal.present();
  }

  async addRecipeToMealPlan() {
    const modal = await this.modalCtrl.create({
      component: AddRecipeToMealPlanModalPage,
      componentProps: {
        recipe: this.recipe,
      },
    });

    modal.present();
  }

  async printRecipe() {
    const printRecipeModal = await this.modalCtrl.create({
      component: PrintRecipeModalPage,
      componentProps: {
        recipe: this.recipe,
        scale: this.scale,
        unitSystem: this.unitSystem,
      },
    });

    printRecipeModal.present();
  }

  async shareRecipe(shareMethod: ShareMethod = "link") {
    const shareModal = await this.modalCtrl.create({
      component: ShareModalPage,
      componentProps: {
        recipe: this.recipe,
        scale: this.scale,
        unitSystem: this.unitSystem,
        shareMethod,
      },
    });
    await shareModal.present();
    await shareModal.onDidDismiss();

    this.loadSharedWithNames();
  }

  async moveToFolder(folderName: "main" | "inbox") {
    if (!this.recipe) return;

    const recipeId = this.recipe.id;
    await this.movingToFolder.run(async () => {
      const response = await this.serverActionsService.recipes.updateRecipe({
        id: recipeId,
        folder: folderName,
      });
      if (!response) return;

      window.location.reload();
    });
  }

  async cloneRecipe() {
    if (!this.recipe) return;

    const recipe = this.recipe;
    const myUserId = this.me()?.id;
    const labelIds = recipe.recipeLabels
      .filter((recipeLabel) => recipeLabel.label.userId === myUserId)
      .map((recipeLabel) => recipeLabel.label.id);

    const response = await this.cloning.run(() =>
      this.serverActionsService.recipes.createRecipe({
        title: recipe.title,
        description: recipe.description,
        yield: recipe.yield,
        activeTime: recipe.activeTime,
        totalTime: recipe.totalTime,
        source: recipe.source,
        url: recipe.url,
        notes: decodeBasicHtmlEntities(recipe.notes),
        ingredients: decodeBasicHtmlEntities(recipe.ingredients),
        instructions: decodeBasicHtmlEntities(recipe.instructions),
        rating: recipe.rating || null,
        folder: this.isOwner && recipe.folder === "inbox" ? "inbox" : "main",
        labelIds,
        imageIds: recipe.recipeImages.map((recipeImage) => recipeImage.imageId),
      }),
    );
    if (!response) return;

    this.navCtrl.navigateForward(RouteMap.RecipePage.getPath(response.id));

    const message = await this.translate
      .get("pages.recipeDetails.cloned")
      .toPromise();
    const toast = await this.toastCtrl.create({
      message,
      duration: 5000,
    });
    toast.present();
  }

  async goToAuth(cb?: () => any) {
    const authModal = await this.modalCtrl.create({
      component: AuthPage,
      componentProps: {
        startWithRegister: !this.isLoggedIn,
      },
    });
    authModal.onDidDismiss().then(() => {
      this.updateIsLoggedIn();
      if (cb) cb();
    });
    authModal.present();
  }

  authAndClone() {
    this.goToAuth(() => {
      if (!this.isLoggedIn) return;

      this.cloneRecipe();
    });
  }

  prettyDateTime(datetime: Date | string | number) {
    if (!datetime) return "";
    return this.utilService.formatDate(datetime, { times: true });
  }

  formatDate(date: Date | string | number) {
    if (!date) return "";
    return this.utilService.formatDate(date, { times: false });
  }

  sortedRecipeImages() {
    return this.recipe?.recipeImages.sort((a, b) => a.order - b.order) || [];
  }

  async openImageViewer() {
    if (!this.recipe) return;

    const imageViewerModal = await this.modalCtrl.create({
      component: ImageViewerComponent,
      cssClass: "imageViewerModal",
      componentProps: {
        imageUrls: this.sortedRecipeImages().map(
          (recipeImage) => recipeImage.image.location,
        ),
      },
    });
    imageViewerModal.present();
  }

  pinRecipe() {
    if (!this.recipe) return;

    this.cookingToolbarService.pinRecipe({
      id: this.recipe.id,
      title: this.recipe.title,
      imageUrl: this.sortedRecipeImages()[0]?.image.location || undefined,
    });
  }

  unpinRecipe() {
    if (!this.recipe) return;

    this.cookingToolbarService.unpinRecipe(this.recipe.id);
  }

  openRecipe(recipeId: string, event?: MouseEvent | KeyboardEvent) {
    this.utilService.openRecipe(this.navCtrl, recipeId, event);
  }

  async enterCookMode() {
    await this.fullscreenService.request();
    this.navCtrl.navigateForward(
      RouteMap.RecipePageCook.getPath(this.recipeId),
    );
  }

  setupWakeLock() {
    if (
      !this.wakeLockRequest &&
      this.preferencesService.preferences[
        RecipeDetailsPreferenceKey.EnableWakeLock
      ]
    ) {
      this.wakeLockService.request().then((wl) => (this.wakeLockRequest = wl));
    }
  }

  releaseWakeLock() {
    if (this.wakeLockRequest) this.wakeLockRequest.release();
    this.wakeLockRequest = null;
  }

  recipeLabelTrackBy(_: number, recipeLabel: { id: string }) {
    return recipeLabel.id;
  }
}
