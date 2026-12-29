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
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonItemGroup,
  IonLabel,
  IonList,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ModalController,
} from "@ionic/angular";
import type { ShoppingListSummary } from "@recipesage/prisma";
import { addIcons } from "ionicons";
import { cartOutline, closeOutline, createOutline } from "ionicons/icons";

import { AlertModalComponent } from "../../../components/alert-modal/alert-modal.component";
import { TextInputComponent } from "../../../components/forms/text-input/text-input.component";
import { UsersWithAccessComponent } from "../../../components/sharing/users-with-access/users-with-access.component";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { ServerActionsService } from "../../../services/server-actions.service";
import { UtilService } from "../../../services/util.service";
import type { ShareableItem } from "../../../utils/sharing/ShareableItem";
import { createBusyState } from "../../../utils/createBusyState";

@Component({
  standalone: true,
  selector: "page-update-shopping-list-modal",
  templateUrl: "update-shopping-list-modal.page.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    AlertModalComponent,
    UsersWithAccessComponent,
    TextInputComponent,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonItemGroup,
    IonLabel,
    IonList,
    IonSpinner,
    IonTitle,
    IonToolbar,
  ],
})
export class UpdateShoppingListModalPage implements OnInit {
  private modalCtrl = inject(ModalController);
  private serverActionsService = inject(ServerActionsService);
  private utilService = inject(UtilService);

  @Input({
    required: true,
  })
  shoppingList!: Readonly<ShoppingListSummary>;

  target!: ShareableItem;
  createdAt = "";
  isRenameModalOpen = false;
  renameInput = "";
  renaming = createBusyState();

  constructor() {
    addIcons({ cartOutline, closeOutline, createOutline });
  }

  ngOnInit() {
    const { id, title, createdAt } = this.shoppingList;
    this.target = { type: "SHOPPING_LIST", id, title };
    this.createdAt = this.utilService.formatDate(createdAt);
  }

  rename() {
    this.renameInput = this.target.title;
    this.isRenameModalOpen = true;
  }

  async submitRename() {
    this.isRenameModalOpen = false;
    const title = this.renameInput.trim();
    if (!title || title === this.target.title) return;

    const response = await this.renaming.run(() =>
      this.serverActionsService.shoppingLists.updateShoppingList({
        id: this.target.id,
        title,
      }),
    );
    if (response) this.target = { ...this.target, title };
  }

  close() {
    this.modalCtrl.dismiss();
  }
}
