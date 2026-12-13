import {
  Component,
  computed,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import { NavController, ModalController } from "@ionic/angular";

import { WebsocketService } from "../../../services/websocket.service";
import { UtilService, RouteMap } from "../../../services/util.service";
import { NewMealPlanModalPage } from "../new-meal-plan-modal/new-meal-plan-modal.page";
import { ServerActionsService } from "../../../services/server-actions.service";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { IS_NATIVE_IOS } from "../../../utils/isNativeIOS";
import { NullStateComponent } from "../../../components/null-state/null-state.component";
import { LoadErrorComponent } from "../../../components/load-error/load-error.component";
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonButton,
  IonMenuButton,
  IonTitle,
  IonContent,
  IonList,
  IonItemGroup,
  IonItem,
  IonIcon,
  IonLabel,
  IonFab,
  IonFabButton,
  IonSpinner,
} from "@ionic/angular";
import { addOutline, calendarOutline } from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "page-meal-plans",
  templateUrl: "meal-plans.page.html",
  styleUrls: ["meal-plans.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    NullStateComponent,
    LoadErrorComponent,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonButton,
    IonMenuButton,
    IonTitle,
    IonContent,
    IonList,
    IonItemGroup,
    IonItem,
    IonIcon,
    IonLabel,
    IonFab,
    IonFabButton,
    IonSpinner,
  ],
})
export class MealPlansPage {
  constructor() {
    addIcons({ addOutline, calendarOutline });
  }

  private navCtrl = inject(NavController);
  private modalCtrl = inject(ModalController);
  private serverActionsService = inject(ServerActionsService);
  private websocketService = inject(WebsocketService);
  private utilService = inject(UtilService);

  isNativeIOS = IS_NATIVE_IOS;

  private meQuery = this.serverActionsService.users.getMeAsSignal();
  me = this.meQuery.value;
  private mealPlansQuery =
    this.serverActionsService.mealPlans.getMealPlansAsSignal();
  mealPlans = computed(() => {
    const plans = this.mealPlansQuery.value();
    if (!plans) return plans;
    return [...plans].sort((a, b) => a.title.localeCompare(b.title));
  });
  mealPlansStatus = this.mealPlansQuery.status;

  ionViewWillEnter() {
    this.loadPlans();

    this.websocketService.on("mealplan:updated", this.onWSEvent);
  }

  ionViewWillLeave() {
    this.websocketService.off("mealplan:updated", this.onWSEvent);
  }

  onWSEvent = () => {
    this.loadPlans();
  };

  loadPlans() {
    this.mealPlansQuery.refresh();
  }

  async newMealPlan() {
    const modal = await this.modalCtrl.create({
      component: NewMealPlanModalPage,
    });
    modal.present();
    modal.onDidDismiss().then(() => {
      this.loadPlans();
    });
  }

  openMealPlan(mealPlanId: string) {
    this.navCtrl.navigateForward(RouteMap.MealPlanPage.getPath(mealPlanId));
  }

  formatItemCreationDate(date: string | Date) {
    return this.utilService.formatDate(date, { now: true });
  }
}
