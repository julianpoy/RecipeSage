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
import { SelectShareRecipientsComponent } from "../../../components/select-share-recipients/select-share-recipients.component";
import { TextInputComponent } from "../../../components/forms/text-input/text-input.component";
import { AcceptFriendRequestsService } from "../../../services/accept-friend-requests.service";
import { ServerActionsService } from "../../../services/server-actions.service";
import type { ShareRecipientOption } from "../../../utils/ShareRecipientOption";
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
    SelectShareRecipientsComponent,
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
  private acceptFriendRequestsService = inject(AcceptFriendRequestsService);
  serverActionsService = inject(ServerActionsService);
  messagingService = inject(MessagingService);
  toastCtrl = inject(ToastController);

  @Input() openAfterCreate = true;

  saving = createBusyState();
  listTitle = "";

  selectedPeople: ShareRecipientOption[] = [];

  async save() {
    const response = await this.saving.run(async () => {
      const areRequestsAccepted =
        await this.acceptFriendRequestsService.acceptRequestsFrom(
          this.selectedPeople,
        );
      if (!areRequestsAccepted) return;

      return this.serverActionsService.shoppingLists.createShoppingList({
        title: this.listTitle,
        collaboratorUserIds: this.selectedPeople.map(({ user }) => user.id),
      });
    });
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
