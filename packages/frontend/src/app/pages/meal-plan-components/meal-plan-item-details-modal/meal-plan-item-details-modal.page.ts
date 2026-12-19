import {
  Input,
  Component,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import {
  NavController,
  ModalController,
  AlertController,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";

import { CookingToolbarService } from "../../../services/cooking-toolbar.service";
import { RouteMap, UtilService } from "../../../services/util.service";

import { NewMealPlanItemModalPage } from "../new-meal-plan-item-modal/new-meal-plan-item-modal.page";
import { AddRecipeToShoppingListModalPage } from "../../recipe-components/add-recipe-to-shopping-list-modal/add-recipe-to-shopping-list-modal.page";

import dayjs from "dayjs";
import type { MealPlanItemSummary } from "@recipesage/prisma";
import { parseNotes, inferRecipeNotation } from "@recipesage/util/shared";
import { linkifyHtml } from "../../../utils/linkify";
import { ServerActionsService } from "../../../services/server-actions.service";
import { createBusyState } from "../../../utils/createBusyState";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonIcon,
  IonContent,
  IonItem,
  IonAvatar,
  IonLabel,
  IonFooter,
  IonList,
  IonItemGroup,
  IonSpinner,
} from "@ionic/angular";
import {
  calendarOutline,
  cartOutline,
  closeOutline,
  copyOutline,
  createOutline,
  documentTextOutline,
  personOutline,
  pinOutline,
  trashOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "page-meal-plan-item-details-modal",
  templateUrl: "meal-plan-item-details-modal.page.html",
  styleUrls: ["meal-plan-item-details-modal.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    IonItem,
    IonAvatar,
    IonLabel,
    IonFooter,
    IonList,
    IonItemGroup,
    IonSpinner,
  ],
})
export class MealPlanItemDetailsModalPage {
  constructor() {
    addIcons({
      calendarOutline,
      cartOutline,
      closeOutline,
      copyOutline,
      createOutline,
      documentTextOutline,
      personOutline,
      pinOutline,
      trashOutline,
    });
  }

  private navCtrl = inject(NavController);
  private translate = inject(TranslateService);
  private utilService = inject(UtilService);
  private modalCtrl = inject(ModalController);
  private alertCtrl = inject(AlertController);
  private serverActionsService = inject(ServerActionsService);
  cookingToolbarService = inject(CookingToolbarService);

  @Input({
    required: true,
  })
  mealPlanId!: string;
  @Input({
    required: true,
  })
  mealItem!: MealPlanItemSummary;
  @Input() customMealOptions: string | null = null;

  modal?: HTMLIonModalElement;

  saving = createBusyState();
  cloning = createBusyState();
  deleting = createBusyState();
  addingToShoppingList = createBusyState();

  parsedNotes: ReturnType<typeof parseNotes> = [];

  ngOnInit() {
    if (this.mealItem.notes) {
      this.parsedNotes = parseNotes(this.mealItem.notes, "1", {
        decimalNotationMode: inferRecipeNotation(
          { notes: this.mealItem.notes },
          this.utilService.getCurrentLocale(),
        ),
      }).map((note) => ({
        ...note,
        htmlContent: linkifyHtml(note.htmlContent),
      }));
    }
  }

  openRecipe(event: MouseEvent) {
    if (!this.mealItem.recipe) return;

    this.utilService.openRecipe(this.navCtrl, this.mealItem.recipe.id, event);
    this.close();
  }

  async edit() {
    const modal = await this.modalCtrl.create({
      component: NewMealPlanItemModalPage,
      componentProps: {
        isEditing: true,
        inputType: this.mealItem.recipe ? "recipe" : "manualEntry",
        title: this.mealItem.title,
        recipe: this.mealItem.recipe,
        scheduledDate: this.mealItem.scheduled
          ? dayjs(this.mealItem.scheduled).format("YYYY-MM-DD")
          : this.mealItem.scheduledDate,
        meal: this.mealItem.meal,
        notes: this.mealItem.notes,
        customMealOptions: this.customMealOptions,
      },
    });
    modal.present();

    const { data } = await modal.onDidDismiss();
    const item = data?.items?.[0];
    if (!item) return;

    const result = await this.saving.run(() =>
      this.serverActionsService.mealPlans.updateMealPlanItems({
        mealPlanId: this.mealPlanId,
        items: [{ id: this.mealItem.id, ...item }],
      }),
    );
    if (!result) return;

    this.close({
      refresh: true,
    });
  }

  async clone() {
    const modal = await this.modalCtrl.create({
      component: NewMealPlanItemModalPage,
      componentProps: {
        isEditing: false,
        inputType: this.mealItem.recipe ? "recipe" : "manualEntry",
        title: this.mealItem.title,
        recipe: this.mealItem.recipe,
        scheduledDate: this.mealItem.scheduledDate,
        meal: this.mealItem.meal,
        notes: this.mealItem.notes,
        customMealOptions: this.customMealOptions,
      },
    });
    modal.present();

    const { data } = await modal.onDidDismiss();
    if (!data?.items?.length) return;

    const result = await this.cloning.run(() =>
      this.serverActionsService.mealPlans.createMealPlanItems({
        mealPlanId: this.mealPlanId,
        items: data.items,
      }),
    );

    if (!result) return;

    this.close({
      refresh: true,
    });
  }

  async delete() {
    const title = (this.mealItem.recipe || this.mealItem).title;
    const header = await this.translate
      .get("pages.mealPlanItemDetailsModal.delete.header")
      .toPromise();
    const message = await this.translate
      .get("pages.mealPlanItemDetailsModal.delete.message", { title })
      .toPromise();
    const del = await this.translate.get("generic.delete").toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: cancel,
          role: "cancel",
        },
        {
          text: del,
          cssClass: "alertDanger",
          handler: () => {
            this._delete();
          },
        },
      ],
    });
    alert.present();
  }

  async _delete() {
    const result = await this.deleting.run(() =>
      this.serverActionsService.mealPlans.deleteMealPlanItems({
        mealPlanId: this.mealPlanId,
        ids: [this.mealItem.id],
      }),
    );
    if (!result) return;

    this.close({
      refresh: true,
    });
  }

  async addToShoppingList() {
    const recipeId = this.mealItem.recipe?.id;
    if (!recipeId) {
      const addManualItemToShoppingListModal = await this.modalCtrl.create({
        component: AddRecipeToShoppingListModalPage,
        componentProps: {
          recipes: [],
          manualItems: [this.mealItem],
        },
      });
      addManualItemToShoppingListModal.present();
      return;
    }

    // Fetch complete recipe (this page is provided with only topical recipe details)
    const response = await this.addingToShoppingList.run(() =>
      this.serverActionsService.recipes.getRecipe({
        id: recipeId,
      }),
    );

    if (response) {
      const addRecipeToShoppingListModal = await this.modalCtrl.create({
        component: AddRecipeToShoppingListModalPage,
        componentProps: {
          recipes: [response],
        },
      });
      addRecipeToShoppingListModal.present();
    }
  }

  pinRecipe() {
    if (!this.mealItem.recipe) return;

    this.cookingToolbarService.pinRecipe({
      id: this.mealItem.recipe.id,
      title: this.mealItem.recipe.title,
      imageUrl: this.mealItem.recipe.recipeImages.at(0)?.image.location,
    });
  }

  unpinRecipe() {
    if (!this.mealItem.recipe) return;

    this.cookingToolbarService.unpinRecipe(this.mealItem.recipe.id);
  }

  formatDate(date: Date | string | number) {
    return dayjs(date).format("YYYY-MM-DD");
  }

  close(args?: any) {
    this.modal?.dismiss(args);
  }
}
