import {
  Component,
  Input,
  inject,
  ChangeDetectionStrategy,
  OnInit,
} from "@angular/core";
import {
  AlertController,
  NavController,
  PopoverController,
  ModalController,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import dayjs from "dayjs";

import { UtilService, RouteMap } from "../../../services/util.service";
import { PreferencesService } from "../../../services/preferences.service";
import {
  GlobalPreferenceKey,
  ShoppingListPreferenceKey,
} from "@recipesage/util/shared";
import { UpdateShoppingListModalPage } from "../update-shopping-list-modal/update-shopping-list-modal.page";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import type {
  ShoppingListItemSummary,
  ShoppingListSummary,
} from "@recipesage/prisma";
import { ServerActionsService } from "../../../services/server-actions.service";
import { createBusyState } from "../../../utils/createBusyState";
import { preventPopoverBackdropDismissWhileBusy } from "../../../utils/preventPopoverBackdropDismissWhileBusy";
import {
  PrintTokenService,
  type PrintableResource,
} from "../../../services/print-token.service";
import { ShoppingListCategoryOrderModalPage } from "../shopping-list-category-order-modal/shopping-list-category-order-modal.page";
import { ShoppingListIgnoreModalPage } from "../shopping-list-ignore-modal/shopping-list-ignore-modal.page";
import {
  IonList,
  IonListHeader,
  IonItem,
  IonSelect,
  IonSelectOption,
  IonToggle,
  IonLabel,
  IonIcon,
  IonSpinner,
} from "@ionic/angular";
import {
  banOutline,
  pencilOutline,
  printOutline,
  removeCircleOutline,
  reorderThreeOutline,
  trashOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "page-shopping-list-popover",
  templateUrl: "shopping-list-popover.page.html",
  styleUrls: ["shopping-list-popover.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    IonList,
    IonListHeader,
    IonItem,
    IonSelect,
    IonSelectOption,
    IonToggle,
    IonLabel,
    IonIcon,
    IonSpinner,
  ],
})
export class ShoppingListPopoverPage implements OnInit {
  constructor() {
    addIcons({
      banOutline,
      pencilOutline,
      printOutline,
      removeCircleOutline,
      reorderThreeOutline,
      trashOutline,
    });

    preventPopoverBackdropDismissWhileBusy(() => this.isBusy());
  }

  private navCtrl = inject(NavController);
  private translate = inject(TranslateService);
  private utilService = inject(UtilService);
  private preferencesService = inject(PreferencesService);
  private serverActionsService = inject(ServerActionsService);
  private popoverCtrl = inject(PopoverController);
  private alertCtrl = inject(AlertController);
  private modalCtrl = inject(ModalController);
  private printTokenService = inject(PrintTokenService);

  @Input({
    required: true,
  })
  shoppingListId!: string;
  @Input({
    required: true,
  })
  shoppingList!: ShoppingListSummary;
  @Input({
    required: true,
  })
  shoppingListItems!: ShoppingListItemSummary[];
  @Input({
    required: true,
  })
  isOwner!: boolean;
  @Input() setReference?: (reference: string) => void;

  isLoadingPrintToken = true;

  get printableResource(): PrintableResource {
    return {
      resourceType: "SHOPPING_LIST",
      resourceId: this.shoppingListId,
    };
  }

  async ngOnInit() {
    await this.printTokenService.fetchPrintToken(this.printableResource, {
      "*": () => {},
    });
    this.isLoadingPrintToken = false;
  }

  preferences = this.preferencesService.preferences;
  preferenceKeys = ShoppingListPreferenceKey;
  removingAllItems = createBusyState();
  deleting = createBusyState();

  isBusy() {
    return this.removingAllItems.busy() || this.deleting.busy();
  }

  savePreferences() {
    this.preferencesService.save();

    this.popoverCtrl.dismiss({
      reprocessOnly: true,
    });
  }

  dismiss() {
    this.popoverCtrl.dismiss();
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

    window.open(
      this.utilService.generatePrintShoppingListURL(this.shoppingListId, {
        groupSimilar: this.preferences[ShoppingListPreferenceKey.GroupSimilar],
        groupCategories:
          this.preferences[ShoppingListPreferenceKey.GroupCategories],
        sortBy: this.preferences[ShoppingListPreferenceKey.SortBy],
        preferredLanguage:
          this.preferences[GlobalPreferenceKey.Language] || undefined,
        today: dayjs().format("YYYY-MM-DD"),
        printToken,
      }),
    );
  }

  async removeAllItems() {
    const header = await this.translate
      .get("pages.shoppingListPopover.removeAll.header")
      .toPromise();
    const message = await this.translate
      .get("pages.shoppingListPopover.removeAll.message")
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const del = await this.translate.get("generic.delete").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: cancel,
          role: "cancel",
          handler: () => {},
        },
        {
          text: del,
          role: "destructive",
          cssClass: "alertDanger",
        },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();

    if (role === "destructive") await this._removeAllItems();

    this.dismiss();
  }

  async _removeAllItems() {
    if (this.shoppingListItems.length === 0) {
      return;
    }

    const itemIds = this.shoppingListItems.map((el: any) => el.id);

    await this.removingAllItems.run(() =>
      this.serverActionsService.shoppingLists.deleteShoppingListItems({
        ids: itemIds,
        shoppingListId: this.shoppingListId,
      }),
    );
  }

  async deleteList() {
    const headerOwner = await this.translate
      .get("pages.shoppingListPopover.deleteList.header")
      .toPromise();
    const messageOwner = await this.translate
      .get("pages.shoppingListPopover.deleteList.message")
      .toPromise();
    const headerCollaborator = await this.translate
      .get("pages.shoppingListPopover.removeSelfFromList.header")
      .toPromise();
    const messageCollaborator = await this.translate
      .get("pages.shoppingListPopover.removeSelfFromList.message")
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

    if (role === "destructive") await this._deleteList();
  }

  async _deleteList() {
    const response = await this.deleting.run(() => {
      const reference = crypto.randomUUID();
      this.setReference?.(reference);

      return this.isOwner
        ? this.serverActionsService.shoppingLists.deleteShoppingList({
            id: this.shoppingListId,
            reference,
          })
        : this.serverActionsService.shoppingLists.detachShoppingList({
            id: this.shoppingListId,
            reference,
          });
    });
    if (!response) return;

    this.popoverCtrl.dismiss({
      reference: response.reference,
      doNotLoad: true,
    });
    this.navCtrl.navigateBack(RouteMap.ShoppingListsPage.getPath());
  }

  async updateList(): Promise<void> {
    const modal = await this.modalCtrl.create({
      component: UpdateShoppingListModalPage,
      componentProps: {
        shoppingList: this.shoppingList,
      },
    });

    this.dismiss();
    await modal.present();
  }

  async showIgnoreModal() {
    const modal = await this.modalCtrl.create({
      component: ShoppingListIgnoreModalPage,
    });
    this.dismiss();
    await modal.present();
  }

  async showCategoryOrderModal() {
    const modal = await this.modalCtrl.create({
      component: ShoppingListCategoryOrderModalPage,
      componentProps: {
        shoppingListId: this.shoppingListId,
        categoryOrder: this.shoppingList.categoryOrder || undefined,
      },
    });
    this.dismiss();
    await modal.present();
  }
}
