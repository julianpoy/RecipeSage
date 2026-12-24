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

import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";
import { CollaborationsService } from "../../services/collaborations.service";
import type { Collaboration } from "../../utils/Collaboration";
import type { CollaborationReference } from "../../utils/CollaborationReference";
import { LoadErrorComponent } from "../load-error/load-error.component";
import { NullStateComponent } from "../null-state/null-state.component";

@Component({
  standalone: true,
  selector: "select-collaborations-modal",
  templateUrl: "select-collaborations-modal.component.html",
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
export class SelectCollaborationsModalComponent implements OnInit {
  private modalCtrl = inject(ModalController);

  private collaborationsService = inject(CollaborationsService);

  @Input() initialSelection: CollaborationReference[] = [];

  loading = true;
  collaborations?: Collaboration[];
  shoppingLists: Collaboration[] = [];
  mealPlans: Collaboration[] = [];
  selectedById = new Map<string, CollaborationReference>();

  constructor() {
    addIcons({ closeOutline });
  }

  ngOnInit() {
    this.selectedById = new Map(
      this.initialSelection.map((item) => [item.id, item]),
    );
    this.load();
  }

  async load() {
    this.loading = true;
    const collaborations = await this.collaborationsService.getCollaborations();
    this.collaborations = collaborations?.filter(({ isMine }) => isMine);
    this.shoppingLists =
      this.collaborations?.filter(({ type }) => type === "SHOPPING_LIST") ?? [];
    this.mealPlans =
      this.collaborations?.filter(({ type }) => type === "MEAL_PLAN") ?? [];
    this.loading = false;
  }

  toggle({ type, id, title }: Collaboration, event: CheckboxCustomEvent) {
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
