import {
  Component,
  Input,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import { ModalController } from "@ionic/angular";
import type { MealPlanSummary } from "@recipesage/prisma";

import { ServerActionsService } from "../../../services/server-actions.service";
import { createBusyState } from "../../../utils/createBusyState";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { SelectCollaboratorsComponent } from "../../../components/select-collaborators/select-collaborators.component";
import { TextInputComponent } from "../../../components/forms/text-input/text-input.component";
import { MealPlanMealOrderModalPage } from "../meal-plan-meal-order-modal/meal-plan-meal-order-modal.page";
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonIcon,
  IonContent,
  IonItem,
  IonLabel,
  IonList,
  IonItemGroup,
  IonFooter,
  IonSpinner,
} from "@ionic/angular";
import { closeOutline, listOutline, reorderThreeOutline } from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "page-update-meal-plan-modal",
  templateUrl: "update-meal-plan-modal.page.html",
  styleUrls: ["update-meal-plan-modal.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    SelectCollaboratorsComponent,
    TextInputComponent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    IonItem,
    IonLabel,
    IonList,
    IonItemGroup,
    IonFooter,
    IonSpinner,
  ],
})
export class UpdateMealPlanModalPage {
  constructor() {
    addIcons({ closeOutline, listOutline, reorderThreeOutline });
  }

  private modalCtrl = inject(ModalController);
  private serverActionsService = inject(ServerActionsService);

  @Input({
    required: true,
  })
  mealPlan!: Readonly<MealPlanSummary>;

  mealPlanTitle = "";
  saving = createBusyState();
  customMealOptions: string | null = null;
  selectedCollaboratorIds: string[] = [];
  loaded = false;

  ionViewWillEnter() {
    this.mealPlanTitle = this.mealPlan.title;
    this.customMealOptions = this.mealPlan.customMealOptions;
    this.selectedCollaboratorIds = this.mealPlan.collaboratorUsers.map(
      (collaboratorUser) => collaboratorUser.user.id,
    );
    this.loaded = true;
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

    if (data?.customMealOptions !== undefined) {
      this.customMealOptions = data.customMealOptions || null;
    }
  }

  async save() {
    const result = await this.saving.run(() =>
      this.serverActionsService.mealPlans.updateMealPlan({
        id: this.mealPlan.id,
        title: this.mealPlanTitle,
        collaboratorUserIds: this.selectedCollaboratorIds,
        customMealOptions: this.customMealOptions,
      }),
    );
    if (!result) return;

    this.modalCtrl.dismiss({
      success: true,
    });
  }

  cancel() {
    this.modalCtrl.dismiss({
      success: false,
    });
  }
}
