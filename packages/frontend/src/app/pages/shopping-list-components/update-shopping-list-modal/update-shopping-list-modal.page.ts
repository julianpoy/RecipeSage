import {
  Component,
  Input,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import {
  ModalController,
  ToastController,
  NavController,
} from "@ionic/angular";
import type { ShoppingListSummary } from "@recipesage/prisma";

import { MessagingService } from "../../../services/messaging.service";
import { UtilService } from "../../../services/util.service";
import { ServerActionsService } from "../../../services/server-actions.service";
import { createBusyState } from "../../../utils/createBusyState";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { SelectCollaboratorsComponent } from "../../../components/select-collaborators/select-collaborators.component";
import { TextInputComponent } from "../../../components/forms/text-input/text-input.component";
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
  selector: "page-update-shopping-list-modal",
  templateUrl: "update-shopping-list-modal.page.html",
  styleUrls: ["update-shopping-list-modal.page.scss"],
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
export class UpdateShoppingListModalPage {
  constructor() {
    addIcons({ closeOutline, listOutline });
  }

  modalCtrl = inject(ModalController);
  navCtrl = inject(NavController);
  utilService = inject(UtilService);
  serverActionsService = inject(ServerActionsService);
  messagingService = inject(MessagingService);
  toastCtrl = inject(ToastController);

  @Input({
    required: true,
  })
  shoppingList!: Readonly<ShoppingListSummary>;

  loaded = false;
  saving = createBusyState();
  listTitle = "";
  selectedCollaboratorIds: string[] = [];

  ionViewWillEnter() {
    this.listTitle = this.shoppingList.title;
    this.selectedCollaboratorIds = this.shoppingList.collaboratorUsers.map(
      (collaboratorUser) => collaboratorUser.user.id,
    );
    this.loaded = true;
  }

  async save() {
    const response = await this.saving.run(() =>
      this.serverActionsService.shoppingLists.updateShoppingList({
        id: this.shoppingList.id,
        title: this.listTitle,
        collaboratorUserIds: this.selectedCollaboratorIds,
      }),
    );
    if (!response) return;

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
