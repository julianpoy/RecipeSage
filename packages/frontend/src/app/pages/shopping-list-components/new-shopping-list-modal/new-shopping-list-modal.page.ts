import {
  Component,
  inject,
  Input,
  ChangeDetectionStrategy,
} from "@angular/core";
import {
  ModalController,
  ToastController,
  NavController,
} from "@ionic/angular";

import { MessagingService } from "../../../services/messaging.service";
import { UtilService, RouteMap } from "../../../services/util.service";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { SelectCollaboratorsComponent } from "../../../components/select-collaborators/select-collaborators.component";
import { TextInputComponent } from "../../../components/forms/text-input/text-input.component";
import { ServerActionsService } from "../../../services/server-actions.service";
import { createBusyState } from "../../../utils/createBusyState";
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonIcon,
  IonContent,
  IonFooter,
  IonSpinner,
  IonLabel,
} from "@ionic/angular";
import { closeOutline, listOutline } from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "page-new-shopping-list-modal",
  templateUrl: "new-shopping-list-modal.page.html",
  styleUrls: ["new-shopping-list-modal.page.scss"],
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
    IonFooter,
    IonSpinner,
    IonLabel,
  ],
})
export class NewShoppingListModalPage {
  constructor() {
    addIcons({ closeOutline, listOutline });
  }

  modalCtrl = inject(ModalController);
  navCtrl = inject(NavController);
  utilService = inject(UtilService);
  serverActionsService = inject(ServerActionsService);
  messagingService = inject(MessagingService);
  toastCtrl = inject(ToastController);

  @Input() openAfterCreate = true;

  saving = createBusyState();
  listTitle = "";

  selectedCollaboratorIds: string[] = [];

  async save() {
    const response = await this.saving.run(() =>
      this.serverActionsService.shoppingLists.createShoppingList({
        title: this.listTitle,
        collaboratorUserIds: this.selectedCollaboratorIds,
      }),
    );
    if (!response) return;

    this.modalCtrl.dismiss({
      success: true,
      id: response.id,
    });
    if (this.openAfterCreate) {
      this.navCtrl.navigateRoot(RouteMap.ShoppingListPage.getPath(response.id));
    }
  }

  cancel() {
    this.modalCtrl.dismiss({
      success: false,
    });
  }
}
