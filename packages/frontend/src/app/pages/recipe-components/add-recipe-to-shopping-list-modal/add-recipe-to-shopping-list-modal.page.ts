import {
  Component,
  EffectRef,
  Injector,
  Input,
  effect,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import {
  NavController,
  ToastController,
  ModalController,
  AlertController,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";

import { UtilService } from "../../../services/util.service";
import { NewShoppingListModalPage } from "../../shopping-list-components/new-shopping-list-modal/new-shopping-list-modal.page";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { SelectIngredientsComponent } from "../../../components/select-ingredients/select-ingredients.component";
import { AlertModalComponent } from "../../../components/alert-modal/alert-modal.component";
import { TextInputComponent } from "../../../components/forms/text-input/text-input.component";
import type { UnitSystem } from "../../../modals/scale-recipe/scale-recipe.component";
import { ServerActionsService } from "../../../services/server-actions.service";
import { createBusyState } from "../../../utils/createBusyState";
import type {
  MealPlanItemSummary,
  RecipeSummary,
  ShoppingListSummary,
} from "@recipesage/prisma";
import {
  SHOPPING_LIST_ITEMS_TITLE_LENGTH_LIMIT,
  ParsedIngredient,
} from "@recipesage/util/shared";
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonIcon,
  IonContent,
  IonItem,
  IonCheckbox,
  IonSelect,
  IonSelectOption,
  IonLabel,
  IonFooter,
  IonSpinner,
  IonList,
  IonItemGroup,
} from "@ionic/angular";
import { closeOutline, createOutline, listOutline } from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "page-add-recipe-to-shopping-list-modal",
  templateUrl: "add-recipe-to-shopping-list-modal.page.html",
  styleUrls: ["add-recipe-to-shopping-list-modal.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    SelectIngredientsComponent,
    AlertModalComponent,
    TextInputComponent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    IonItem,
    IonCheckbox,
    IonSelect,
    IonSelectOption,
    IonLabel,
    IonFooter,
    IonSpinner,
    IonList,
    IonItemGroup,
  ],
})
export class AddRecipeToShoppingListModalPage {
  navCtrl = inject(NavController);
  translate = inject(TranslateService);
  utilService = inject(UtilService);
  toastCtrl = inject(ToastController);
  alertCtrl = inject(AlertController);
  modalCtrl = inject(ModalController);
  serverActionsService = inject(ServerActionsService);
  private injector = inject(Injector);

  @Input({
    required: true,
  })
  recipes!: Pick<RecipeSummary, "id" | "title" | "ingredients">[];
  @Input() manualItems: Pick<MealPlanItemSummary, "id" | "title">[] = [];
  @Input() scale: string = "1";
  @Input() unitSystem: UnitSystem = "original";
  selectedIngredientsByRecipeIndex = new Map<number, ParsedIngredient[]>();
  allManualItemsSelected = true;
  deselectedManualItemIds = new Set<string>();
  editedTitleByManualItemId = new Map<string, string>();
  isEditManualItemModalOpen = false;
  editManualItemId = "";
  editManualItemInput = "";
  titleLengthLimit = SHOPPING_LIST_ITEMS_TITLE_LENGTH_LIMIT;

  private shoppingListsQuery =
    this.serverActionsService.shoppingLists.getShoppingLists();
  shoppingLists?: ShoppingListSummary[];

  destinationShoppingList?: ShoppingListSummary;

  saving = createBusyState();

  constructor() {
    addIcons({ closeOutline, createOutline, listOutline });
    effect(() => {
      const lists = this.shoppingListsQuery.value();
      if (!lists) return;
      this.shoppingLists = [...lists].sort((a, b) =>
        a.title.localeCompare(b.title),
      );
      this.destinationShoppingList = this.shoppingLists.find(
        (el) => el.id === this.destinationShoppingList?.id,
      );
      if (!this.destinationShoppingList) this.selectLastUsedShoppingList();
    });
  }

  ionViewWillEnter() {
    this.shoppingListsQuery.refresh();
  }

  selectLastUsedShoppingList() {
    if (!this.shoppingLists) return;

    const lastUsedShoppingListId = localStorage.getItem(
      "lastUsedShoppingListId",
    );
    this.destinationShoppingList = this.shoppingLists.find(
      (el) => el.id === lastUsedShoppingListId,
    );
  }

  saveLastUsedShoppingList() {
    if (!this.destinationShoppingList) return;

    localStorage.setItem(
      "lastUsedShoppingListId",
      this.destinationShoppingList.id,
    );
  }

  selectedIngredientsChange(
    recipeIndex: number,
    selectedIngredients: ParsedIngredient[],
  ) {
    this.selectedIngredientsByRecipeIndex.set(recipeIndex, selectedIngredients);
  }

  toggleManualItem(manualItemId: string, selected: boolean) {
    if (selected) {
      this.deselectedManualItemIds.delete(manualItemId);
    } else {
      this.deselectedManualItemIds.add(manualItemId);
    }
  }

  toggleAllManualItems(selected: boolean) {
    this.allManualItemsSelected = selected;
    this.deselectedManualItemIds = new Set(
      selected ? [] : this.manualItems.map((manualItem) => manualItem.id),
    );
  }

  getManualItemTitle(manualItem: Pick<MealPlanItemSummary, "id" | "title">) {
    return (
      this.editedTitleByManualItemId.get(manualItem.id) ?? manualItem.title
    );
  }

  showEditManualItemInput(
    manualItem: Pick<MealPlanItemSummary, "id" | "title">,
  ) {
    this.editManualItemId = manualItem.id;
    this.editManualItemInput = this.getManualItemTitle(manualItem);
    this.isEditManualItemModalOpen = true;
  }

  submitEditManualItem() {
    const editedTitle = this.editManualItemInput.trim();
    if (!editedTitle) return;

    this.isEditManualItemModalOpen = false;
    this.editedTitleByManualItemId.set(this.editManualItemId, editedTitle);
  }

  getSelectedItems() {
    const ingredientItems = this.recipes.flatMap((recipe, recipeIndex) =>
      (this.selectedIngredientsByRecipeIndex.get(recipeIndex) ?? []).map(
        (ingredient) => ({
          title: ingredient.plaintextContent,
          recipeId: recipe.id,
        }),
      ),
    );
    const manualItems = this.manualItems
      .filter((manualItem) => !this.deselectedManualItemIds.has(manualItem.id))
      .map((manualItem) => ({
        title: this.getManualItemTitle(manualItem),
        recipeId: null,
      }));

    return [...ingredientItems, ...manualItems]
      .map((item) => ({
        ...item,
        title: item.title
          .trim()
          .slice(0, SHOPPING_LIST_ITEMS_TITLE_LENGTH_LIMIT),
      }))
      .filter((item) => item.title.length > 0);
  }

  isFormValid() {
    if (!this.destinationShoppingList) return false;

    return this.getSelectedItems().length > 0;
  }

  async save() {
    if (!this.destinationShoppingList) return;

    this.saveLastUsedShoppingList();

    const shoppingListId = this.destinationShoppingList.id;

    const items = this.getSelectedItems();

    if (items.length === 0) {
      this.modalCtrl.dismiss();
      return;
    }

    const response = await this.saving.run(() =>
      this.serverActionsService.shoppingLists.createShoppingListItems({
        shoppingListId,
        items,
      }),
    );
    if (!response) return;

    this.modalCtrl.dismiss();
  }

  async createShoppingList() {
    const message = await this.translate
      .get("pages.addRecipeToShoppingListModal.newListSuccess")
      .toPromise();

    const modal = await this.modalCtrl.create({
      component: NewShoppingListModalPage,
      componentProps: {
        openAfterCreate: false,
      },
    });
    modal.present();
    modal.onDidDismiss().then(({ data }) => {
      if (!data || !data.success || typeof data.id !== "string") return;
      const newId = data.id;

      this.shoppingListsQuery.refresh();

      let ref: EffectRef;
      ref = effect(
        () => {
          const lists = this.shoppingListsQuery.value();
          if (!lists) return;
          const newList = lists.find((l) => l.id === newId);
          if (!newList) return;
          ref.destroy();
          if (lists.length === 1) {
            this.destinationShoppingList = newList;
          } else {
            void this.toastCtrl
              .create({
                message,
                duration: 6000,
              })
              .then((toast) => toast.present());
          }
        },
        { injector: this.injector },
      );
    });
  }

  cancel() {
    this.modalCtrl.dismiss();
  }
}
