import {
  Component,
  inject,
  Input,
  ChangeDetectionStrategy,
  OnInit,
} from "@angular/core";
import {
  NavController,
  ModalController,
  AlertController,
  PopoverController,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import dayjs from "dayjs";

import { RouteMap, UtilService } from "../../../services/util.service";
import { PreferencesService } from "../../../services/preferences.service";
import {
  GlobalPreferenceKey,
  MealPlanPreferenceKey,
  MealPlanViewTypeOptions,
} from "@recipesage/util/shared";
import { ICalMealPlanModalPage } from "../ical-meal-plan-modal/ical-meal-plan-modal.page";
import { ServerActionsService } from "../../../services/server-actions.service";
import { createBusyState } from "../../../utils/createBusyState";
import { preventPopoverBackdropDismissWhileBusy } from "../../../utils/preventPopoverBackdropDismissWhileBusy";
import { UpdateMealPlanModalPage } from "../update-meal-plan-modal/update-meal-plan-modal.page";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import {
  PrintTokenService,
  type PrintableResource,
} from "../../../services/print-token.service";
import type { MealPlanSummary } from "@recipesage/prisma";
import {
  IonList,
  IonListHeader,
  IonItem,
  IonSelect,
  IonSelectOption,
  IonLabel,
  IonIcon,
  IonSpinner,
} from "@ionic/angular";
import {
  cartOutline,
  copyOutline,
  cutOutline,
  nutritionOutline,
  pencilOutline,
  pinOutline,
  printOutline,
  shareOutline,
  trashOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "page-meal-plan-popover",
  templateUrl: "meal-plan-popover.page.html",
  styleUrls: ["meal-plan-popover.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    IonList,
    IonListHeader,
    IonItem,
    IonSelect,
    IonSelectOption,
    IonLabel,
    IonIcon,
    IonSpinner,
  ],
})
export class MealPlanPopoverPage implements OnInit {
  constructor() {
    addIcons({
      cartOutline,
      copyOutline,
      cutOutline,
      nutritionOutline,
      pencilOutline,
      pinOutline,
      printOutline,
      shareOutline,
      trashOutline,
    });

    preventPopoverBackdropDismissWhileBusy(() => this.deleting.busy());
  }

  private popoverCtrl = inject(PopoverController);
  private modalCtrl = inject(ModalController);
  private translate = inject(TranslateService);
  private navCtrl = inject(NavController);
  private preferencesService = inject(PreferencesService);
  private serverActionsService = inject(ServerActionsService);
  private alertCtrl = inject(AlertController);
  private utilService = inject(UtilService);
  private printTokenService = inject(PrintTokenService);

  preferences = this.preferencesService.preferences;
  preferenceKeys = MealPlanPreferenceKey;
  viewTypeOptions = MealPlanViewTypeOptions;
  deleting = createBusyState();

  @Input({
    required: true,
  })
  mealPlanId!: string;
  @Input({
    required: true,
  })
  mealPlan!: MealPlanSummary;
  @Input({
    required: true,
  })
  isOwner!: boolean;
  @Input() setReference?: (reference: string) => void;
  @Input() calendarCenter?: Date;
  @Input() viewType?: string;

  isLoadingPrintToken = true;

  get printableResource(): PrintableResource {
    return {
      resourceType: "MEAL_PLAN",
      resourceId: this.mealPlanId,
    };
  }

  async ngOnInit() {
    await this.printTokenService.fetchPrintToken(this.printableResource, {
      "*": () => {},
    });
    this.isLoadingPrintToken = false;
  }

  savePreferences() {
    this.preferencesService.save();

    this.popoverCtrl.dismiss({
      reload: true,
    });
  }

  dismiss() {
    this.popoverCtrl.dismiss();
  }

  async ical() {
    const modal = await this.modalCtrl.create({
      component: ICalMealPlanModalPage,
      componentProps: {
        mealPlanId: this.mealPlanId,
      },
    });

    modal.present();
    this.dismiss();
  }

  async print() {
    let printToken = this.printTokenService.getValidPrintToken(
      this.printableResource,
    );
    if (!printToken) {
      this.isLoadingPrintToken = true;
      printToken = await this.printTokenService.fetchPrintToken(
        this.printableResource,
      );
      this.isLoadingPrintToken = false;
      if (!printToken) return;
    }

    const viewType =
      this.viewType || this.preferences[MealPlanPreferenceKey.ViewType];

    window.open(
      this.utilService.generatePrintMealPlanURL(this.mealPlanId, {
        viewType,
        calendarMonth: this.calendarCenter
          ? this.calendarCenter.getMonth() + 1
          : undefined,
        calendarYear: this.calendarCenter
          ? this.calendarCenter.getFullYear()
          : undefined,
        startOfWeek:
          this.preferences[MealPlanPreferenceKey.StartOfWeek] || undefined,
        preferredLanguage:
          this.preferences[GlobalPreferenceKey.Language] || undefined,
        today: dayjs().format("YYYY-MM-DD"),
        printToken,
      }),
    );

    this.dismiss();
  }

  bulkAddToShoppingList() {
    this.popoverCtrl.dismiss({
      bulkAddToShoppingList: true,
    });
  }

  calculateNutrition() {
    this.popoverCtrl.dismiss({
      calculateNutrition: true,
    });
  }

  pinRecipes() {
    this.popoverCtrl.dismiss({
      pinRecipes: true,
    });
  }

  copySelected() {
    this.popoverCtrl.dismiss({
      copy: true,
    });
  }

  moveSelected() {
    this.popoverCtrl.dismiss({
      move: true,
    });
  }

  deleteSelected() {
    this.popoverCtrl.dismiss({
      delete: true,
    });
  }

  async deleteMealPlan() {
    const headerOwner = await this.translate
      .get("pages.mealPlanPopover.deletePlan.header")
      .toPromise();
    const headerCollaborator = await this.translate
      .get("pages.mealPlanPopover.removeSelfFromPlan.header")
      .toPromise();
    const messageOwner = await this.translate
      .get("pages.mealPlanPopover.deletePlan.message")
      .toPromise();
    const messageCollaborator = await this.translate
      .get("pages.mealPlanPopover.removeSelfFromPlan.message")
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const delOwner = await this.translate.get("generic.delete").toPromise();
    const delCollaborator = await this.translate
      .get("generic.confirm")
      .toPromise();

    const alert = await this.alertCtrl.create({
      header: this.isOwner ? headerOwner : headerCollaborator,
      message: this.isOwner ? messageOwner : messageCollaborator,
      buttons: [
        {
          text: cancel,
          role: "cancel",
          handler: () => {},
        },
        {
          text: this.isOwner ? delOwner : delCollaborator,
          role: "destructive",
          cssClass: "alertDanger",
        },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();

    if (role === "destructive") await this._deleteMealPlan();
  }

  async _deleteMealPlan() {
    const result = await this.deleting.run(() => {
      const reference = crypto.randomUUID();
      this.setReference?.(reference);

      return this.isOwner
        ? this.serverActionsService.mealPlans.deleteMealPlan({
            id: this.mealPlanId,
            reference,
          })
        : this.serverActionsService.mealPlans.detachMealPlan({
            id: this.mealPlanId,
            reference,
          });
    });
    if (!result) return;

    this.popoverCtrl.dismiss();
    this.navCtrl.navigateBack(RouteMap.MealPlansPage.getPath());
  }

  async updateMealPlan(): Promise<void> {
    const modal = await this.modalCtrl.create({
      component: UpdateMealPlanModalPage,
      componentProps: {
        mealPlan: this.mealPlan,
      },
    });

    await modal.present();
    await modal.onDidDismiss();

    this.popoverCtrl.dismiss({
      reload: true,
    });
  }
}
