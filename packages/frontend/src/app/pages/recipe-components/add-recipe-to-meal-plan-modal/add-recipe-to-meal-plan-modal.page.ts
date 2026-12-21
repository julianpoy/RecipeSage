import {
  Component,
  EffectRef,
  Injector,
  Input,
  effect,
  inject,
  signal,
  ChangeDetectionStrategy,
} from "@angular/core";
import { ToastController, ModalController } from "@ionic/angular";

import { NewMealPlanModalPage } from "../../meal-plan-components/new-meal-plan-modal/new-meal-plan-modal.page";
import { TranslateService } from "@ngx-translate/core";
import { ServerActionsService } from "../../../services/server-actions.service";
import { createBusyState } from "../../../utils/createBusyState";
import { RefreshableSignal } from "../../../services/server-actions/actions-base";
import type { MealPlanItemSummary, MealPlanSummary } from "@recipesage/prisma";
import { MEAL_PLAN_ITEMS_NOTES_LENGTH_LIMIT } from "@recipesage/util/shared";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { MealCalendarComponent } from "../../../components/meal-calendar/meal-calendar.component";
import { SelectMealComponent } from "../../../components/select-meal/select-meal.component";
import { TextAreaComponent } from "../../../components/forms/text-area/text-area.component";
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonIcon,
  IonContent,
  IonItem,
  IonSelect,
  IonSelectOption,
  IonLabel,
  IonList,
  IonItemGroup,
  IonFooter,
  IonSpinner,
} from "@ionic/angular";
import { calendarOutline, closeOutline } from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "page-add-recipe-to-meal-plan-modal",
  templateUrl: "add-recipe-to-meal-plan-modal.page.html",
  styleUrls: ["add-recipe-to-meal-plan-modal.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    MealCalendarComponent,
    SelectMealComponent,
    TextAreaComponent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    IonItem,
    IonSelect,
    IonSelectOption,
    IonLabel,
    IonList,
    IonItemGroup,
    IonFooter,
    IonSpinner,
  ],
})
export class AddRecipeToMealPlanModalPage {
  private translate = inject(TranslateService);
  private serverActionsService = inject(ServerActionsService);
  private toastCtrl = inject(ToastController);
  private modalCtrl = inject(ModalController);
  private injector = inject(Injector);

  @Input() recipe: any;

  private mealPlansQuery =
    this.serverActionsService.mealPlans.getMealPlansAsSignal();
  private mealPlanItemsQuerySig = signal<
    RefreshableSignal<MealPlanItemSummary[]> | undefined
  >(undefined);
  mealPlans?: MealPlanSummary[];

  selectedMealPlan?: MealPlanSummary;
  selectedMealPlanItems?: MealPlanItemSummary[];
  meal?: string;
  notes = "";
  saving = createBusyState();

  readonly notesMaxLength = MEAL_PLAN_ITEMS_NOTES_LENGTH_LIMIT;

  @Input() reference?: string;

  selectedDays: string[] = [];

  constructor() {
    addIcons({ calendarOutline, closeOutline });
    effect(() => {
      const mealPlans = this.mealPlansQuery.value();
      if (!mealPlans) return;
      this.mealPlans = [...mealPlans].sort((a, b) =>
        a.title.localeCompare(b.title),
      );
      const selected = this.selectedMealPlan;
      if (selected && !this.mealPlans.some((mp) => mp.id === selected.id)) {
        this.selectedMealPlan = undefined;
        this.selectedMealPlanItems = undefined;
      }
      if (!this.selectedMealPlan) this.selectLastUsedMealPlan();
    });
    effect(() => {
      const items = this.mealPlanItemsQuerySig()?.value();
      if (!items) return;
      this.selectedMealPlanItems = items;
    });
  }

  ionViewWillEnter() {
    this.mealPlansQuery.refresh();
  }

  selectLastUsedMealPlan() {
    if (!this.mealPlans) return;

    const lastUsedMealPlanId = localStorage.getItem("lastUsedMealPlanId");
    const matchingPlans = this.mealPlans.filter(
      (mealPlan) => mealPlan.id === lastUsedMealPlanId,
    );
    if (matchingPlans.length > 0) {
      this.selectedMealPlan = matchingPlans[0];
      this.loadMealPlan(this.selectedMealPlan.id);
    } else if (this.mealPlans.length === 1) {
      this.selectedMealPlan = this.mealPlans[0];
      this.loadMealPlan(this.selectedMealPlan.id);
    }
  }

  saveLastUsedMealPlan() {
    if (!this.selectedMealPlan) return;

    localStorage.setItem("lastUsedMealPlanId", this.selectedMealPlan.id);
  }

  loadMealPlan(id: string) {
    this.selectedMealPlanItems = undefined;
    this.mealPlanItemsQuerySig.set(
      this.serverActionsService.mealPlans.getMealPlanItemsAsSignal({
        mealPlanId: id,
      }),
    );
  }

  isFormValid() {
    if (!this.selectedMealPlan || !this.selectedDays[0]) return false;

    return this.meal && this.meal.length > 0;
  }

  async save() {
    if (!this.selectedMealPlan || !this.selectedDays[0] || !this.meal) return;

    this.saveLastUsedMealPlan();

    const mealPlanId = this.selectedMealPlan.id;
    const meal = this.meal;

    const result = await this.saving.run(() =>
      this.serverActionsService.mealPlans.createMealPlanItems({
        mealPlanId,
        items: this.selectedDays.map((scheduledDate) => ({
          title: this.recipe.title,
          recipeId: this.recipe.id,
          meal,
          notes: this.notes,
          scheduledDate,
        })),
      }),
    );

    if (result) this.modalCtrl.dismiss();
  }

  async createMealPlan() {
    const message = await this.translate
      .get("pages.addRecipeToMealPlanModal.newMealPlanSuccess")
      .toPromise();

    const modal = await this.modalCtrl.create({
      component: NewMealPlanModalPage,
    });
    modal.present();
    modal.onDidDismiss().then(({ data }) => {
      if (!data || !data.success || typeof data.id !== "string") return;
      const newId = data.id;

      this.mealPlansQuery.refresh();

      let ref: EffectRef;
      ref = effect(
        () => {
          const mealPlans = this.mealPlansQuery.value();
          if (!mealPlans) return;
          const newMealPlan = mealPlans.find((mp) => mp.id === newId);
          if (!newMealPlan) return;
          ref.destroy();
          if (mealPlans.length === 1) {
            this.selectedMealPlan = newMealPlan;
            this.loadMealPlan(newMealPlan.id);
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
