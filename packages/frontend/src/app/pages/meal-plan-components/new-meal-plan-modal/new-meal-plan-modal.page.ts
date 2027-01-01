import {
  Component,
  inject,
  ChangeDetectionStrategy,
  signal,
} from "@angular/core";
import { NavController, ModalController } from "@ionic/angular";

import { RouteMap } from "../../../services/util.service";
import { SharingService } from "../../../services/sharing/sharing.service";
import { ServerActionsService } from "../../../services/server-actions.service";
import type { UserToShareWith } from "../../../utils/sharing/UserToShareWith";
import { createBusyState } from "../../../utils/createBusyState";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { SelectUsersToShareWithComponent } from "../../../components/sharing/select-users-to-share-with/select-users-to-share-with.component";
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
  selector: "page-new-meal-plan-modal",
  templateUrl: "new-meal-plan-modal.page.html",
  styleUrls: ["new-meal-plan-modal.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    SelectUsersToShareWithComponent,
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
export class NewMealPlanModalPage {
  constructor() {
    addIcons({ closeOutline, listOutline, reorderThreeOutline });
  }

  private navCtrl = inject(NavController);
  private modalCtrl = inject(ModalController);
  private sharingService = inject(SharingService);
  private serverActionsService = inject(ServerActionsService);

  mealPlanTitle = "";
  saving = createBusyState();
  customMealOptions: string | null = null;
  selectedUsers = signal<UserToShareWith[]>([]);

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
    const result = await this.saving.run(async () => {
      const areRequestsAccepted =
        await this.sharingService.acceptFriendRequests(this.selectedUsers());
      if (!areRequestsAccepted) return;

      return this.serverActionsService.mealPlans.createMealPlan({
        title: this.mealPlanTitle,
        collaboratorUserIds: this.selectedUsers().map(({ user }) => user.id),
        customMealOptions: this.customMealOptions,
      });
    });
    if (!result) return;

    this.modalCtrl.dismiss({
      success: true,
      id: result.id,
    });
    this.navCtrl.navigateForward(RouteMap.MealPlanPage.getPath(result.id));
  }

  cancel() {
    this.modalCtrl.dismiss({
      success: false,
    });
  }
}
