import {
  Component,
  Input,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import { PopoverController } from "@ionic/angular";

import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { CookingToolbarService } from "../../../services/cooking-toolbar.service";
import { PreferencesService } from "../../../services/preferences.service";
import { WakeLockService } from "../../../services/wakelock.service";
import { TimerService } from "../../../services/timer.service";
import { createBusyStateById } from "../../../utils/createBusyStateById";
import { preventPopoverBackdropDismissWhileBusy } from "../../../utils/preventPopoverBackdropDismissWhileBusy";
import {
  RecipeDetailsPreferenceKey,
  RecipeDetailsLayoutOptions,
} from "@recipesage/util/shared";
import {
  IonList,
  IonListHeader,
  IonItem,
  IonLabel,
  IonToggle,
  IonIcon,
  IonSelect,
  IonSelectOption,
  IonSpinner,
} from "@ionic/angular";
import {
  browsersOutline,
  createOutline,
  eyeOutline,
  flagOutline,
  pinOutline,
  restaurantOutline,
  shareOutline,
  timerOutline,
  trashOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";

export type DiscoverRecipePopoverStayOpenAction = "unpublish";

export type DiscoverRecipePopoverAction =
  | "edit"
  | "pin"
  | "unpin"
  | "enterCookMode"
  | "newTimer"
  | "updateWakeLock"
  | "share"
  | "report";

@Component({
  standalone: true,
  selector: "page-discover-recipe-popover",
  templateUrl: "discover-recipe-popover.page.html",
  styleUrls: ["discover-recipe-popover.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    IonList,
    IonListHeader,
    IonItem,
    IonLabel,
    IonToggle,
    IonIcon,
    IonSelect,
    IonSelectOption,
    IonSpinner,
  ],
})
export class DiscoverRecipePopoverPage {
  private popoverCtrl = inject(PopoverController);
  private preferencesService = inject(PreferencesService);
  private wakeLockService = inject(WakeLockService);
  cookingToolbarService = inject(CookingToolbarService);
  timerService = inject(TimerService);

  @Input({ required: true }) recipeId!: string;
  @Input() isAuthor = false;
  @Input({ required: true }) runAction!: (
    action: DiscoverRecipePopoverStayOpenAction,
  ) => Promise<void>;

  preferences = this.preferencesService.preferences;
  preferenceKeys = RecipeDetailsPreferenceKey;
  layoutOptions = RecipeDetailsLayoutOptions;

  wakeLockCapable: boolean;

  runningAction = createBusyStateById();

  constructor() {
    addIcons({
      browsersOutline,
      createOutline,
      eyeOutline,
      flagOutline,
      pinOutline,
      restaurantOutline,
      shareOutline,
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

  closeWithAction(action: DiscoverRecipePopoverAction) {
    if (this.runningAction.isAnyBusy()) return;

    this.popoverCtrl.dismiss({
      action,
    });
  }

  async runActionAndClose(action: DiscoverRecipePopoverStayOpenAction) {
    if (this.runningAction.isAnyBusy()) return;

    await this.runningAction.run(action, () => this.runAction(action));
    this.popoverCtrl.dismiss();
  }
}
