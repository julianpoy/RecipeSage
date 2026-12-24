import {
  ChangeDetectionStrategy,
  Component,
  Input,
  inject,
  type OnInit,
} from "@angular/core";
import {
  IonButton,
  IonButtons,
  IonCheckbox,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonItem,
  IonItemGroup,
  IonLabel,
  IonList,
  IonListHeader,
  IonSearchbar,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ModalController,
  type CheckboxCustomEvent,
  type InfiniteScrollCustomEvent,
  type SearchbarCustomEvent,
} from "@ionic/angular";
import type { LabelSummary, RecipeSummaryLite } from "@recipesage/prisma";
import { SEARCH_TERM_LENGTH_LIMIT } from "@recipesage/util/shared";
import { addIcons } from "ionicons";
import { closeOutline } from "ionicons/icons";

import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";
import { ServerActionsService } from "../../services/server-actions.service";
import { LoadErrorComponent } from "../load-error/load-error.component";
import { NullStateComponent } from "../null-state/null-state.component";

const RECIPE_PAGE_SIZE = 50;

interface SelectedItem {
  id: string;
  title: string;
}

export interface RecipesAndLabelsSelection {
  labels: SelectedItem[];
  recipes: SelectedItem[];
}

@Component({
  standalone: true,
  selector: "select-recipes-and-labels-modal",
  templateUrl: "select-recipes-and-labels-modal.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    LoadErrorComponent,
    NullStateComponent,
    IonButton,
    IonButtons,
    IonCheckbox,
    IonContent,
    IonFooter,
    IonHeader,
    IonIcon,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    IonItem,
    IonItemGroup,
    IonLabel,
    IonList,
    IonListHeader,
    IonSearchbar,
    IonSpinner,
    IonTitle,
    IonToolbar,
  ],
})
export class SelectRecipesAndLabelsModalComponent implements OnInit {
  private modalCtrl = inject(ModalController);
  private serverActionsService = inject(ServerActionsService);

  readonly searchTermMaxLength = SEARCH_TERM_LENGTH_LIMIT;

  @Input() initialSelection: RecipesAndLabelsSelection = {
    labels: [],
    recipes: [],
  };

  selectedLabelsById = new Map<string, SelectedItem>();
  selectedRecipesById = new Map<string, SelectedItem>();

  searchText = "";
  labels: LabelSummary[] = [];
  recipes: RecipeSummaryLite[] = [];
  hasMoreRecipes = false;
  loading = true;
  loadFailed = false;
  private loadGeneration = 0;

  constructor() {
    addIcons({ closeOutline });
  }

  ngOnInit() {
    for (const label of this.initialSelection.labels) {
      this.selectedLabelsById.set(label.id, label);
    }
    for (const recipe of this.initialSelection.recipes) {
      this.selectedRecipesById.set(recipe.id, recipe);
    }

    this.loadLabels();
    this.loadRecipes();
  }

  get matchingLabels() {
    const query = this.searchText.toLowerCase();
    return this.labels.filter((label) =>
      label.title.toLowerCase().includes(query),
    );
  }

  get selectedCount() {
    return this.selectedLabelsById.size + this.selectedRecipesById.size;
  }

  private async loadLabels() {
    const labels = await this.serverActionsService.labels.getLabels();
    if (!labels) return;

    this.labels = labels
      .filter((label) => label._count.recipeLabels > 0)
      .sort((a, b) => a.title.localeCompare(b.title));
  }

  onSearchInput(event: SearchbarCustomEvent) {
    this.searchText = event.detail.value?.trim() ?? "";
    this.loadRecipes();
  }

  async loadRecipes() {
    this.loadGeneration++;
    this.recipes = [];
    this.hasMoreRecipes = false;
    this.loading = true;
    this.loadFailed = false;
    await this.fetchNextRecipes();
  }

  async loadMoreRecipes(event: InfiniteScrollCustomEvent) {
    await this.fetchNextRecipes();
    await event.target.complete();
  }

  private async fetchNextRecipes() {
    const { searchText, loadGeneration } = this;
    const response = searchText
      ? await this.serverActionsService.recipes.searchRecipes({
          searchTerm: searchText,
          folder: "main",
        })
      : await this.serverActionsService.recipes.getRecipes({
          folder: "main",
          orderBy: "title",
          orderDirection: "asc",
          offset: this.recipes.length,
          limit: RECIPE_PAGE_SIZE,
        });
    if (loadGeneration !== this.loadGeneration) return;

    this.loading = false;
    if (!response) {
      this.loadFailed = true;
      this.hasMoreRecipes = false;
      return;
    }

    this.recipes = searchText
      ? response.recipes
      : [...this.recipes, ...response.recipes];
    this.hasMoreRecipes =
      !searchText && this.recipes.length < response.totalCount;
  }

  toggle(
    selectedItemsById: Map<string, SelectedItem>,
    { id, title }: SelectedItem,
    event: CheckboxCustomEvent,
  ) {
    if (event.detail.checked) {
      selectedItemsById.set(id, { id, title });
    } else {
      selectedItemsById.delete(id);
    }
  }

  done() {
    this.modalCtrl.dismiss({
      labels: [...this.selectedLabelsById.values()],
      recipes: [...this.selectedRecipesById.values()],
    } satisfies RecipesAndLabelsSelection);
  }

  cancel() {
    this.modalCtrl.dismiss();
  }
}
