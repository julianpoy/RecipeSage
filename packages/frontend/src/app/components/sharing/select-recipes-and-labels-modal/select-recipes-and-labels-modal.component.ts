import {
  ChangeDetectionStrategy,
  Component,
  computed,
  Input,
  inject,
  signal,
  type OnInit,
} from "@angular/core";
import {
  IonButton,
  IonButtons,
  IonCheckbox,
  IonChip,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonItem,
  IonItemGroup,
  IonLabel,
  IonList,
  IonListHeader,
  IonSearchbar,
  IonSegment,
  IonSegmentButton,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ModalController,
  type CheckboxCustomEvent,
  type SearchbarCustomEvent,
} from "@ionic/angular";
import type { RecipeSummaryLite } from "@recipesage/prisma";
import { SEARCH_TERM_LENGTH_LIMIT } from "@recipesage/util/shared";
import { addIcons } from "ionicons";
import {
  closeOutline,
  documentTextOutline,
  pricetagOutline,
} from "ionicons/icons";

import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { ServerActionsService } from "../../../services/server-actions.service";
import type { ShareableItem } from "../../../utils/sharing/ShareableItem";
import { LoadErrorComponent } from "../../load-error/load-error.component";
import { NullStateComponent } from "../../null-state/null-state.component";

const RECENT_RECIPE_COUNT = 20;

@Component({
  standalone: true,
  selector: "select-recipes-and-labels-modal",
  templateUrl: "select-recipes-and-labels-modal.component.html",
  styleUrls: ["select-recipes-and-labels-modal.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    LoadErrorComponent,
    NullStateComponent,
    IonButton,
    IonButtons,
    IonCheckbox,
    IonChip,
    IonContent,
    IonFooter,
    IonHeader,
    IonIcon,
    IonItem,
    IonItemGroup,
    IonLabel,
    IonList,
    IonListHeader,
    IonSearchbar,
    IonSegment,
    IonSegmentButton,
    IonSpinner,
    IonTitle,
    IonToolbar,
  ],
})
export class SelectRecipesAndLabelsModalComponent implements OnInit {
  private modalCtrl = inject(ModalController);
  private serverActionsService = inject(ServerActionsService);

  readonly searchTermMaxLength = SEARCH_TERM_LENGTH_LIMIT;

  @Input() initialItems: ShareableItem[] = [];

  selectedItems = signal<ShareableItem[]>([]);
  hasChanges = signal(false);

  tab = signal<"recipes" | "labels">("recipes");
  searchText = signal("");

  recipes = signal<RecipeSummaryLite[]>([]);
  isLoadingRecipes = signal(true);
  hasLoadFailed = signal(false);

  private labelsQuery = this.serverActionsService.labels.getLabelsAsSignal();
  labelsStatus = this.labelsQuery.status;
  matchingLabels = computed(() => {
    const searchText = this.searchText().toLowerCase();
    return (this.labelsQuery.value() ?? [])
      .filter((label) => label.title.toLowerCase().includes(searchText))
      .sort((a, b) => a.title.localeCompare(b.title));
  });

  constructor() {
    addIcons({ closeOutline, documentTextOutline, pricetagOutline });
  }

  ngOnInit() {
    this.selectedItems.set(this.initialItems);
    this.loadRecipes();
  }

  loadLabels() {
    return this.labelsQuery.refresh();
  }

  onSearchInput(event: SearchbarCustomEvent) {
    this.searchText.set(event.detail.value?.trim() ?? "");
    this.loadRecipes();
  }

  async loadRecipes() {
    const searchText = this.searchText();
    this.isLoadingRecipes.set(true);
    this.hasLoadFailed.set(false);

    const response = searchText
      ? await this.serverActionsService.recipes.searchRecipes({
          searchTerm: searchText,
          folder: "main",
        })
      : await this.serverActionsService.recipes.getRecipes({
          folder: "main",
          orderBy: "updatedAt",
          orderDirection: "desc",
          offset: 0,
          limit: RECENT_RECIPE_COUNT,
        });
    if (this.searchText() !== searchText) return;

    this.isLoadingRecipes.set(false);
    this.hasLoadFailed.set(!response);
    this.recipes.set(response?.recipes ?? []);
  }

  isSelected(id: string) {
    return this.selectedItems().some((item) => item.id === id);
  }

  toggle(item: ShareableItem, event: CheckboxCustomEvent) {
    if (!event.detail.checked) {
      this.remove(item);
      return;
    }

    this.selectedItems.update((items) => [item, ...items]);
    this.hasChanges.set(true);
  }

  remove({ id }: ShareableItem) {
    this.selectedItems.update((items) =>
      items.filter((item) => item.id !== id),
    );
    this.hasChanges.set(true);
  }

  done() {
    this.modalCtrl.dismiss(this.selectedItems());
  }

  cancel() {
    this.modalCtrl.dismiss();
  }
}
