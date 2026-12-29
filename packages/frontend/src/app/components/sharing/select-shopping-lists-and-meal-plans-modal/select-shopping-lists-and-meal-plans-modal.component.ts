import {
  ChangeDetectionStrategy,
  Component,
  computed,
  Input,
  inject,
  type OnInit,
} from "@angular/core";
import {
  IonButton,
  IonButtons,
  IonCheckbox,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonItem,
  IonItemGroup,
  IonLabel,
  IonList,
  IonListHeader,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ModalController,
  type CheckboxCustomEvent,
} from "@ionic/angular";
import { addIcons } from "ionicons";
import { closeOutline } from "ionicons/icons";

import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { SharingService } from "../../../services/sharing/sharing.service";
import type { ShoppingListOrMealPlan } from "../../../utils/sharing/ShoppingListOrMealPlan";
import type { ShoppingListOrMealPlanReference } from "../../../utils/sharing/ShoppingListOrMealPlanReference";
import { LoadErrorComponent } from "../../load-error/load-error.component";
import { NullStateComponent } from "../../null-state/null-state.component";

@Component({
  standalone: true,
  selector: "select-shopping-lists-and-meal-plans-modal",
  templateUrl: "select-shopping-lists-and-meal-plans-modal.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    LoadErrorComponent,
    NullStateComponent,
    IonButton,
    IonButtons,
    IonCheckbox,
    IonContent,
    IonFooter,
    IonHeader,
    IonIcon,
    IonItem,
    IonItemGroup,
    IonLabel,
    IonList,
    IonListHeader,
    IonSpinner,
    IonTitle,
    IonToolbar,
  ],
})
export class SelectShoppingListsAndMealPlansModalComponent implements OnInit {
  private modalCtrl = inject(ModalController);

  private sharingService = inject(SharingService);

  @Input() initialSelection: ShoppingListOrMealPlanReference[] = [];

  private listsAndPlansQuery =
    this.sharingService.getShoppingListsAndMealPlansAsSignal();
  status = this.listsAndPlansQuery.status;
  myListsAndPlans = computed(() =>
    this.listsAndPlansQuery.value()?.filter(({ isMine }) => isMine),
  );
  shoppingLists = computed(
    () =>
      this.myListsAndPlans()?.filter(({ type }) => type === "SHOPPING_LIST") ??
      [],
  );
  mealPlans = computed(
    () =>
      this.myListsAndPlans()?.filter(({ type }) => type === "MEAL_PLAN") ?? [],
  );
  selectedById = new Map<string, ShoppingListOrMealPlanReference>();

  constructor() {
    addIcons({ closeOutline });
  }

  ngOnInit() {
    this.selectedById = new Map(
      this.initialSelection.map((item) => [item.id, item]),
    );
  }

  load() {
    return this.listsAndPlansQuery.refresh();
  }

  toggle(
    { type, id, title }: ShoppingListOrMealPlan,
    event: CheckboxCustomEvent,
  ) {
    if (event.detail.checked) {
      this.selectedById.set(id, { type, id, title });
    } else {
      this.selectedById.delete(id);
    }
  }

  done() {
    this.modalCtrl.dismiss([...this.selectedById.values()]);
  }

  cancel() {
    this.modalCtrl.dismiss();
  }
}
