import {
  Component,
  Input,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import { PopoverController } from "@ionic/angular";
import { PreferencesService } from "../../../services/preferences.service";
import {
  RecipeDetailsPreferenceKey,
  RecipeDetailsLayoutOptions,
} from "@recipesage/util/shared";
import { WakeLockService } from "../../../services/wakelock.service";
import { CookingToolbarService } from "../../../services/cooking-toolbar.service";
import { TimerService } from "../../../services/timer.service";
import type {
  RecipeAccessLevel,
  RecipeSummary,
  UserPublic,
} from "@recipesage/prisma";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { createBusyStateById } from "../../../utils/createBusyStateById";
import { preventPopoverBackdropDismissWhileBusy } from "../../../utils/preventPopoverBackdropDismissWhileBusy";
import {
  FeatureFlagService,
  FeatureFlagKeys,
} from "../../../services/feature-flag.service";
import {
  IonList,
  IonListHeader,
  IonItem,
  IonIcon,
  IonToggle,
  IonLabel,
  IonSelect,
  IonSelectOption,
  IonSpinner,
} from "@ionic/angular";
import {
  browsersOutline,
  calendarOutline,
  cloudDownloadOutline,
  compassOutline,
  copyOutline,
  createOutline,
  eyeOutline,
  listOutline,
  pinOutline,
  printOutline,
  restaurantOutline,
  shareOutline,
  timeOutline,
  timerOutline,
  trashOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";

export type RecipeDetailsPopoverStayOpenAction =
  "delete" | "clone" | "moveToMain" | "setLastMadeToday";

export type RecipeDetailsPopoverActionTypes =
  | "authAndClone"
  | "addToShoppingList"
  | "addToMealPlan"
  | "share"
  | "print"
  | "pin"
  | "unpin"
  | "edit"
  | "versionHistory"
  | "updateWakeLock"
  | "enterCookMode"
  | "newTimer"
  | "publishToDiscover";

@Component({
  standalone: true,
  selector: "page-recipe-details-popover",
  templateUrl: "recipe-details-popover.page.html",
  styleUrls: ["recipe-details-popover.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    IonList,
    IonListHeader,
    IonItem,
    IonIcon,
    IonToggle,
    IonLabel,
    IonSelect,
    IonSelectOption,
    IonSpinner,
  ],
})
export class RecipeDetailsPopoverPage {
  private preferencesService = inject(PreferencesService);
  private wakeLockService = inject(WakeLockService);
  cookingToolbarService = inject(CookingToolbarService);
  timerService = inject(TimerService);
  private featureFlagService = inject(FeatureFlagService);
  private popoverCtrl = inject(PopoverController);

  @Input({
    required: true,
  })
  recipe!: RecipeSummary;
  @Input({
    required: true,
  })
  accessLevel!: RecipeAccessLevel;
  @Input({
    required: true,
  })
  me: UserPublic | null = null;
  @Input({
    required: true,
  })
  isLoggedIn!: boolean;

  preferences = this.preferencesService.preferences;
  preferenceKeys = RecipeDetailsPreferenceKey;
  layoutOptions = RecipeDetailsLayoutOptions;
  enableDiscover =
    this.featureFlagService.flags[FeatureFlagKeys.EnableDiscover];

  wakeLockCapable: boolean;

  @Input({
    required: true,
  })
  runAction!: (action: RecipeDetailsPopoverStayOpenAction) => Promise<void>;

  runningAction = createBusyStateById();

  constructor() {
    addIcons({
      browsersOutline,
      calendarOutline,
      cloudDownloadOutline,
      compassOutline,
      copyOutline,
      createOutline,
      eyeOutline,
      listOutline,
      pinOutline,
      printOutline,
      restaurantOutline,
      shareOutline,
      timeOutline,
      timerOutline,
      trashOutline,
    });
    this.wakeLockCapable = this.wakeLockService.isCapable;

    preventPopoverBackdropDismissWhileBusy(() =>
      this.runningAction.isAnyBusy(),
    );
  }

  savePreferences() {
    this.preferencesService.save();
  }

  closeWithAction(name: RecipeDetailsPopoverActionTypes) {
    if (this.runningAction.isAnyBusy()) return;

    this.popoverCtrl.dismiss({
      action: name,
    });
  }

  async runActionAndClose(action: RecipeDetailsPopoverStayOpenAction) {
    if (this.runningAction.isAnyBusy()) return;

    await this.runningAction.run(action, () => this.runAction(action));
    this.popoverCtrl.dismiss();
  }
}
