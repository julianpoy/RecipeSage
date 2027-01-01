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
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonItemGroup,
  IonLabel,
  IonList,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ModalController,
} from "@ionic/angular";
import type { MealPlanSummary } from "@recipesage/prisma";
import { addIcons } from "ionicons";
import {
  calendarOutline,
  closeOutline,
  createOutline,
  reorderThreeOutline,
} from "ionicons/icons";

import { AlertModalComponent } from "../../../components/alert-modal/alert-modal.component";
import { TextInputComponent } from "../../../components/forms/text-input/text-input.component";
import { UsersWithAccessComponent } from "../../../components/sharing/users-with-access/users-with-access.component";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { ServerActionsService } from "../../../services/server-actions.service";
import { UtilService } from "../../../services/util.service";
import type { ShareableItem } from "../../../utils/sharing/ShareableItem";
import { createBusyState } from "../../../utils/createBusyState";
import { MealPlanMealOrderModalPage } from "../meal-plan-meal-order-modal/meal-plan-meal-order-modal.page";

@Component({
  standalone: true,
  selector: "page-update-meal-plan-modal",
  templateUrl: "update-meal-plan-modal.page.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    AlertModalComponent,
    UsersWithAccessComponent,
    TextInputComponent,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonItemGroup,
    IonLabel,
    IonList,
    IonSpinner,
    IonTitle,
    IonToolbar,
  ],
})
export class UpdateMealPlanModalPage implements OnInit {
  private modalCtrl = inject(ModalController);
  private serverActionsService = inject(ServerActionsService);
  private utilService = inject(UtilService);

  @Input({
    required: true,
  })
  mealPlan!: Readonly<MealPlanSummary>;

  title = "";
  shareableItem!: ShareableItem;
  createdAt = "";
  isRenameModalOpen = false;
  renameInput = "";
  renaming = createBusyState();
  customMealOptions: string | null = null;
  savingMealOptions = createBusyState();

  constructor() {
    addIcons({
      calendarOutline,
      closeOutline,
      createOutline,
      reorderThreeOutline,
    });
  }

  ngOnInit() {
    const { id, title, createdAt } = this.mealPlan;
    this.title = title;
    this.shareableItem = { type: "MEAL_PLAN", id, title };
    this.createdAt = this.utilService.formatDate(createdAt);
    this.customMealOptions = this.mealPlan.customMealOptions;
  }

  rename() {
    this.renameInput = this.title;
    this.isRenameModalOpen = true;
  }

  async submitRename() {
    this.isRenameModalOpen = false;
    const title = this.renameInput.trim();
    if (!title || title === this.title) return;

    const response = await this.renaming.run(() =>
      this.serverActionsService.mealPlans.updateMealPlan({
        id: this.mealPlan.id,
        title,
      }),
    );
    if (!response) return;

    this.title = title;
    this.shareableItem = { ...this.shareableItem, title };
  }

  async openCustomMealOptions() {
    const modal = await this.modalCtrl.create({
      component: MealPlanMealOrderModalPage,
      componentProps: {
        customMealOptions: this.customMealOptions || undefined,
      },
    });
    await modal.present();

    const { data } = await modal.onDidDismiss();
    if (data?.customMealOptions === undefined) return;

    const customMealOptions = data.customMealOptions || null;
    const response = await this.savingMealOptions.run(() =>
      this.serverActionsService.mealPlans.updateMealPlan({
        id: this.mealPlan.id,
        customMealOptions,
      }),
    );
    if (response) this.customMealOptions = customMealOptions;
  }

  close() {
    this.modalCtrl.dismiss();
  }
}
