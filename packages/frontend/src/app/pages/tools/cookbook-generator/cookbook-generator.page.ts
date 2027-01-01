import { Component, inject, ChangeDetectionStrategy } from "@angular/core";
import {
  NavController,
  ModalController,
  type ItemReorderEventDetail,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import type { LabelSummary, RecipeSummary } from "@recipesage/prisma";
import {
  addOutline,
  bookOutline,
  pricetagOutline,
  removeCircleOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";

import { RouteMap } from "../../../services/util.service";
import { PreferencesService } from "../../../services/preferences.service";
import { ServerActionsService } from "../../../services/server-actions.service";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { InfoBlockComponent } from "../../../components/info-block/info-block.component";
import { SelectRecipeModalComponent } from "../../../components/select-recipe-modal/select-recipe-modal.component";
import { SelectLabelModalComponent } from "../../../components/select-label-modal/select-label-modal.component";
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonBackButton,
  IonTitle,
  IonContent,
  IonList,
  IonListHeader,
  IonItem,
  IonLabel,
  IonToggle,
  IonReorderGroup,
  IonReorder,
  IonButton,
  IonIcon,
  IonSpinner,
  IonText,
} from "@ionic/angular";
import { TextInputComponent } from "../../../components/forms/text-input/text-input.component";
import { TextAreaComponent } from "../../../components/forms/text-area/text-area.component";

const MAX_RECIPES = 1000;
const RECIPE_PAGE_SIZE = 200;

interface CookbookRecipe {
  id: string;
  title: string;
}

@Component({
  standalone: true,
  selector: "page-cookbook-generator",
  templateUrl: "cookbook-generator.page.html",
  styleUrls: ["cookbook-generator.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    TextInputComponent,
    TextAreaComponent,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonTitle,
    IonContent,
    IonList,
    IonListHeader,
    IonItem,
    IonLabel,
    IonToggle,
    IonReorderGroup,
    IonReorder,
    IonButton,
    IonIcon,
    IonSpinner,
    IonText,
    InfoBlockComponent,
  ],
})
export class CookbookGeneratorPage {
  private navCtrl = inject(NavController);
  private modalCtrl = inject(ModalController);
  private translate = inject(TranslateService);
  private serverActionsService = inject(ServerActionsService);
  private preferencesService = inject(PreferencesService);

  defaultBackHref: string = RouteMap.ToolsPage.getPath();
  exportPath: string = RouteMap.ExportPage.getPath();

  title = "";
  subtitle = "";
  introduction = "";
  author = "";
  includeToc = true;
  includePageNumbers = false;
  includeImages = true;
  includeLabels = false;
  includeLastMade = false;
  includeLinkedRecipes = false;
  includeRecipeSageUrl = false;

  recipes: CookbookRecipe[] = [];
  loadingRecipes = false;
  startingJob = false;

  maxRecipes = MAX_RECIPES;

  constructor() {
    addIcons({ addOutline, bookOutline, pricetagOutline, removeCircleOutline });
  }

  async addRecipe() {
    const modal = await this.modalCtrl.create({
      component: SelectRecipeModalComponent,
    });
    await modal.present();
    const { data } = await modal.onDidDismiss<RecipeSummary>();
    if (!data) return;
    this.addRecipes([{ id: data.id, title: data.title }]);
  }

  async addLabel() {
    const modal = await this.modalCtrl.create({
      component: SelectLabelModalComponent,
    });
    await modal.present();
    const { data } = await modal.onDidDismiss<LabelSummary>();
    if (!data) return;
    await this.addRecipesFromLabel(data.title);
  }

  private async addRecipesFromLabel(labelTitle: string) {
    this.loadingRecipes = true;

    const collected = new Map<string, CookbookRecipe>();
    try {
      let offset = 0;
      while (true) {
        const response = await this.serverActionsService.recipes.getRecipes({
          folder: "main",
          orderBy: "title",
          orderDirection: "asc",
          offset,
          limit: RECIPE_PAGE_SIZE,
          labels: [labelTitle],
          includeAllFriends:
            this.preferencesService.includesFriendsRecipesWhenBrowsing,
        });
        if (!response) break;

        for (const recipe of response.recipes) {
          collected.set(recipe.id, { id: recipe.id, title: recipe.title });
        }
        offset += response.recipes.length;

        if (response.recipes.length === 0 || offset >= response.totalCount) {
          break;
        }
      }
    } finally {
      this.loadingRecipes = false;
    }

    this.addRecipes([...collected.values()]);
  }

  private addRecipes(newRecipes: CookbookRecipe[]) {
    const existingIds = new Set(this.recipes.map((recipe) => recipe.id));
    for (const recipe of newRecipes) {
      if (existingIds.has(recipe.id)) continue;
      existingIds.add(recipe.id);
      this.recipes.push(recipe);
    }
  }

  removeRecipe(recipe: CookbookRecipe) {
    this.recipes = this.recipes.filter((item) => item.id !== recipe.id);
  }

  onReorder(event: CustomEvent<ItemReorderEventDetail>) {
    const item = this.recipes.splice(event.detail.from, 1)?.[0];
    if (item) {
      this.recipes.splice(event.detail.to, 0, item);
    }
    event.detail.complete(false);
  }

  canGenerate() {
    return (
      this.title.trim().length > 0 &&
      this.recipes.length > 0 &&
      this.recipes.length <= MAX_RECIPES
    );
  }

  async generate() {
    if (!this.canGenerate() || this.startingJob) return;

    this.startingJob = true;
    let response;
    try {
      response = await this.serverActionsService.jobs.startCookbookJob({
        title: this.title.trim(),
        subtitle: this.subtitle.trim() || undefined,
        introduction: this.introduction.trim() || undefined,
        author: this.author.trim() || undefined,
        includeToc: this.includeToc,
        includePageNumbers: this.includePageNumbers,
        includeImages: this.includeImages,
        includeLabels: this.includeLabels,
        includeLastMade: this.includeLastMade,
        includeLinkedRecipes: this.includeLinkedRecipes,
        includeRecipeSageUrl: this.includeRecipeSageUrl,
        recipeIds: this.recipes.map((recipe) => recipe.id),
      });
    } finally {
      this.startingJob = false;
    }

    if (response) {
      this.navCtrl.navigateForward(RouteMap.JobsPage.getPath());
    }
  }
}
