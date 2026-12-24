import { Component, inject, ChangeDetectionStrategy } from "@angular/core";
import { NavController, ModalController } from "@ionic/angular";

import { RouteMap } from "../../../services/util.service";
import { AcceptFriendRequestsService } from "../../../services/accept-friend-requests.service";
import { ServerActionsService } from "../../../services/server-actions.service";
import type { ShareRecipientOption } from "../../../utils/ShareRecipientOption";
import { createBusyState } from "../../../utils/createBusyState";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { SelectShareRecipientsComponent } from "../../../components/select-share-recipients/select-share-recipients.component";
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
    SelectShareRecipientsComponent,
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
  private acceptFriendRequestsService = inject(AcceptFriendRequestsService);
  private serverActionsService = inject(ServerActionsService);

  mealPlanTitle = "";
  saving = createBusyState();
  customMealOptions: string | null = null;
  selectedPeople: ShareRecipientOption[] = [];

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
        await this.acceptFriendRequestsService.acceptRequestsFrom(
          this.selectedPeople,
        );
      if (!areRequestsAccepted) return;

      return this.serverActionsService.mealPlans.createMealPlan({
        title: this.mealPlanTitle,
        collaboratorUserIds: this.selectedPeople.map(({ user }) => user.id),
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
