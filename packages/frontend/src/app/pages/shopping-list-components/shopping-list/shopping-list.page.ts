import {
  Component,
  computed,
  effect,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import { ActivatedRoute } from "@angular/router";
import {
  NavController,
  ToastController,
  ModalController,
  PopoverController,
  AlertController,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";

import { WebsocketService } from "../../../services/websocket.service";
import { UtilService, RouteMap } from "../../../services/util.service";
import { PreferencesService } from "../../../services/preferences.service";
import {
  getShoppingListCategoryI18nKey,
  ShoppingListItemSummariesByGroupAndCategory,
  ShoppingListPreferenceKey,
} from "@recipesage/util/shared";
import { getShoppingListItemGroupings } from "@recipesage/util/shared";

import { NewShoppingListItemModalPage } from "../new-shopping-list-item-modal/new-shopping-list-item-modal.page";
import { ShoppingListPopoverPage } from "../shopping-list-popover/shopping-list-popover.page";
import { Title } from "@angular/platform-browser";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { IS_NATIVE_IOS } from "../../../utils/isNativeIOS";
import { createBusyState } from "../../../utils/createBusyState";
import { ShoppingListItemComponent } from "../../../components/shopping-list-item/shopping-list-item.component";
import { ShoppingListGroupComponent } from "../../../components/shopping-list-group/shopping-list-group.component";
import { NullStateComponent } from "../../../components/null-state/null-state.component";
import { LoadErrorComponent } from "../../../components/load-error/load-error.component";
import { ServerActionsService } from "../../../services/server-actions.service";
import { UpdateShoppingListModalPage } from "../update-shopping-list-modal/update-shopping-list-modal.page";
import type {
  ShoppingListItemSummary,
  ShoppingListSummary,
} from "@recipesage/prisma";
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonBackButton,
  IonTitle,
  IonButton,
  IonIcon,
  IonContent,
  IonList,
  IonListHeader,
  IonItemGroup,
  IonLabel,
  IonItem,
  IonFab,
  IonFabButton,
  IonSpinner,
} from "@ionic/angular";
import {
  addOutline,
  arrowUndoOutline,
  cartOutline,
  chevronDown,
  chevronForward,
  optionsOutline,
  trashOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "page-shopping-list",
  templateUrl: "shopping-list.page.html",
  styleUrls: ["shopping-list.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    ShoppingListItemComponent,
    ShoppingListGroupComponent,
    NullStateComponent,
    LoadErrorComponent,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonTitle,
    IonButton,
    IonIcon,
    IonContent,
    IonList,
    IonListHeader,
    IonItemGroup,
    IonLabel,
    IonItem,
    IonFab,
    IonFabButton,
    IonSpinner,
  ],
})
export class ShoppingListPage {
  navCtrl = inject(NavController);
  translate = inject(TranslateService);
  serverActionsService = inject(ServerActionsService);
  websocketService = inject(WebsocketService);
  utilService = inject(UtilService);
  preferencesService = inject(PreferencesService);
  toastCtrl = inject(ToastController);
  modalCtrl = inject(ModalController);
  alertCtrl = inject(AlertController);
  popoverCtrl = inject(PopoverController);
  route = inject(ActivatedRoute);
  private titleService = inject(Title);

  isNativeIOS = IS_NATIVE_IOS;

  defaultBackHref: string = RouteMap.ShoppingListsPage.getPath();

  private meQuery = this.serverActionsService.users.getMeAsSignal();
  me = this.meQuery.value;
  shoppingListId: string = (() => {
    const id = this.route.snapshot.paramMap.get("shoppingListId");
    if (!id) {
      this.navCtrl.navigateRoot(RouteMap.ShoppingListsPage.getPath());
      throw new Error("Shopping list ID not provided");
    }
    return id;
  })();
  private shoppingListQuery =
    this.serverActionsService.shoppingLists.getShoppingListAsSignal(
      {
        id: this.shoppingListId,
      },
      {
        404: () => this.handleListNoLongerAvailable(),
      },
    );
  private shoppingListItemsQuery =
    this.serverActionsService.shoppingLists.getShoppingListItemsAsSignal(
      {
        shoppingListId: this.shoppingListId,
      },
      {
        404: () => this.handleListNoLongerAvailable(),
      },
    );
  private shoppingListsQuery =
    this.serverActionsService.shoppingLists.getShoppingListsAsSignal();
  shoppingList = this.shoppingListQuery.value;
  shoppingListItems = this.shoppingListItemsQuery.value;
  shoppingListItemsStatus = this.shoppingListItemsQuery.status;
  otherShoppingLists = computed<ShoppingListSummary[]>(() =>
    (this.shoppingListsQuery.value() || [])
      .filter((shoppingList) => shoppingList.id !== this.shoppingListId)
      .sort((a, b) => a.title.localeCompare(b.title)),
  );

  items: ShoppingListItemSummary[] = [];
  completedItems: ShoppingListItemSummary[] = [];
  restoringCompletedItems = createBusyState();
  removingCompletedItems = createBusyState();
  groupTitles: string[] = [];
  categoryTitles: string[] = [];
  categoryTitleCollapsed: Record<string, boolean> = {};
  itemsByGroupTitle: Record<string, ShoppingListItemSummary[]> = {};
  itemsByCategoryTitle: Record<string, ShoppingListItemSummary[]> = {};
  groupsByCategoryTitle: ShoppingListItemSummariesByGroupAndCategory = {};
  groupTitleExpanded: Record<string, boolean> = {};
  itemsByRecipeId: Record<string, ShoppingListItemSummary[]> = {};
  recipeIds: string[] = [];

  preferences = this.preferencesService.preferences;
  preferenceKeys = ShoppingListPreferenceKey;

  reference = "0";

  private handlingListNoLongerAvailable = false;

  constructor() {
    addIcons({
      addOutline,
      arrowUndoOutline,
      cartOutline,
      chevronDown,
      chevronForward,
      optionsOutline,
      trashOutline,
    });
    effect(() => {
      const shoppingList = this.shoppingList();
      const shoppingListItems = this.shoppingListItems();
      if (!shoppingList || !shoppingListItems) return;
      this.processList(shoppingListItems, shoppingList.categoryOrder);
      this.translate
        .get("generic.labeledPageTitle", { title: shoppingList.title })
        .toPromise()
        .then((title) => this.titleService.setTitle(title));
    });
  }

  ionViewWillEnter() {
    this.loadList();
    this.shoppingListsQuery.refresh();

    this.websocketService.on("shoppinglist:updated", this.onWSEvent);
  }

  ionViewWillLeave() {
    this.websocketService.off("shoppinglist:updated", this.onWSEvent);
  }

  onWSEvent = (data: Record<string, string>) => {
    if (
      data.shoppingListId === this.shoppingListId &&
      data.reference !== this.reference
    ) {
      this.reference = data.reference;
      this.loadList();
    }
  };

  async processList(
    _items: ShoppingListItemSummary[],
    categoryOrder: string | null,
  ) {
    const items = _items
      .filter((item) => !item.completed)
      .map((el) => ({
        ...el,
        categoryTitle: this.parseCategoryTitle(
          el.categoryTitle || "::uncategorized",
        ),
      }));
    const completedItems = _items
      .filter((item) => item.completed)
      .map((el) => ({
        ...el,
        categoryTitle: this.parseCategoryTitle(
          el.categoryTitle || "::uncategorized",
        ),
      }));

    this.recipeIds = [];
    this.itemsByRecipeId = {};

    for (const item of items) {
      // Recipe grouping
      if (!item.recipe) continue;

      const recipeId = item.recipe.id + item.createdAt;

      if (this.recipeIds.indexOf(recipeId) === -1)
        this.recipeIds.push(recipeId);

      if (!this.itemsByRecipeId[recipeId]) this.itemsByRecipeId[recipeId] = [];
      this.itemsByRecipeId[recipeId].push(item);
    }

    const {
      items: sortedItems,
      groupTitles,
      categoryTitles,
      itemsByGroupTitle,
      itemsByCategoryTitle,
      groupsByCategoryTitle,
    } = getShoppingListItemGroupings(
      items,
      this.preferences[ShoppingListPreferenceKey.SortBy],
      this.parseCategoryTitle("::uncategorized"),
      categoryOrder,
    );

    this.items = sortedItems;
    this.groupTitles = groupTitles;
    this.categoryTitles = categoryTitles;
    this.itemsByGroupTitle = itemsByGroupTitle;
    this.itemsByCategoryTitle = itemsByCategoryTitle;
    this.groupsByCategoryTitle = groupsByCategoryTitle;

    const { items: sortedCompletedItems } = getShoppingListItemGroupings(
      completedItems,
      this.preferences[ShoppingListPreferenceKey.SortBy],
      this.parseCategoryTitle("::uncategorized"),
      categoryOrder,
    );

    this.completedItems = sortedCompletedItems;
  }

  loadList() {
    this.shoppingListQuery.refresh();
    this.shoppingListItemsQuery.refresh();
  }

  async handleListNoLongerAvailable() {
    if (this.handlingListNoLongerAvailable) return;
    this.handlingListNoLongerAvailable = true;

    const message = await this.translate
      .get("pages.shoppingList.noLongerAvailable")
      .toPromise();

    const toast = await this.toastCtrl.create({
      message,
      duration: 5000,
    });
    toast.present();

    this.navCtrl.navigateBack(RouteMap.ShoppingListsPage.getPath());
  }

  async completeItems(items: ShoppingListItemSummary[], completed: boolean) {
    if (!this.shoppingList()) return;

    if (completed && this.preferences[ShoppingListPreferenceKey.PreferDelete]) {
      return this.removeItems(items);
    }

    const reference = crypto.randomUUID();
    this.reference = reference;

    const response =
      await this.serverActionsService.shoppingLists.updateShoppingListItems({
        shoppingListId: this.shoppingListId,
        items: items.map((item) => ({
          id: item.id,
          completed,
        })),
        reference,
      });
    if (!response) return;

    this.loadList();
  }

  restoreCompletedItems() {
    return this.restoringCompletedItems.run(() =>
      this.completeItems(this.completedItems, false),
    );
  }

  async recategorizeItems(
    items: ShoppingListItemSummary[],
    categoryTitle: string,
  ) {
    if (!this.shoppingList()) return;

    const reference = crypto.randomUUID();
    this.reference = reference;

    const response =
      await this.serverActionsService.shoppingLists.updateShoppingListItems({
        shoppingListId: this.shoppingListId,
        items: items.map((item) => ({
          id: item.id,
          categoryTitle,
        })),
        reference,
      });
    if (!response) return;

    this.loadList();
  }

  async retitleItems(items: ShoppingListItemSummary[], title: string) {
    if (!this.shoppingList()) return;

    const reference = crypto.randomUUID();
    this.reference = reference;

    const response =
      await this.serverActionsService.shoppingLists.updateShoppingListItems({
        shoppingListId: this.shoppingListId,
        items: items.map((item) => ({
          id: item.id,
          title,
        })),
        reference,
      });
    if (!response) return;

    this.loadList();
  }

  private async _createItemsInList(
    items: ShoppingListItemSummary[],
    destinationShoppingListId: string,
  ) {
    const rawItemsById = new Map(
      (this.shoppingListItems() || []).map((item) => [item.id, item]),
    );

    return this.serverActionsService.shoppingLists.createShoppingListItems({
      shoppingListId: destinationShoppingListId,
      items: items.map((item) => ({
        title: item.title,
        recipeId: item.recipeId,
        completed: item.completed,
        categoryTitle: rawItemsById.get(item.id)?.categoryTitle || undefined,
      })),
    });
  }

  async copyItemsToList(
    items: ShoppingListItemSummary[],
    destinationShoppingListId: string,
  ) {
    if (!this.shoppingList()) return;
    if (!items.length) return;

    const destination = this.otherShoppingLists().find(
      (shoppingList) => shoppingList.id === destinationShoppingListId,
    );
    if (!destination) return;

    const createResponse = await this._createItemsInList(items, destination.id);
    if (!createResponse) return;

    const message = await this.translate
      .get("pages.shoppingList.copiedToList", {
        itemCount: items.length,
        title: destination.title,
      })
      .toPromise();

    const toast = await this.toastCtrl.create({
      message,
      duration: 5000,
    });
    toast.present();
  }

  async moveItemsToList(
    items: ShoppingListItemSummary[],
    destinationShoppingListId: string,
  ) {
    if (!this.shoppingList()) return;
    if (!items.length) return;

    const destination = this.otherShoppingLists().find(
      (shoppingList) => shoppingList.id === destinationShoppingListId,
    );
    if (!destination) return;

    const createResponse = await this._createItemsInList(items, destination.id);
    if (!createResponse) return;

    const reference = crypto.randomUUID();
    this.reference = reference;

    const deleteResponse =
      await this.serverActionsService.shoppingLists.deleteShoppingListItems(
        {
          shoppingListId: this.shoppingListId,
          ids: items.map((item) => item.id),
          reference,
        },
        {
          0: () => {},
          500: () => {},
        },
      );

    this.loadList();

    if (!deleteResponse) {
      const failureHeader = await this.translate
        .get("pages.shoppingList.movedToListPartialFailure.header")
        .toPromise();
      const failureMessage = await this.translate
        .get("pages.shoppingList.movedToListPartialFailure", {
          title: destination.title,
        })
        .toPromise();
      const okay = await this.translate.get("generic.okay").toPromise();

      const failureAlert = await this.alertCtrl.create({
        header: failureHeader,
        message: failureMessage,
        buttons: [okay],
      });
      failureAlert.present();
      return;
    }

    const message = await this.translate
      .get("pages.shoppingList.movedToList", {
        itemCount: items.length,
        title: destination.title,
      })
      .toPromise();

    const toast = await this.toastCtrl.create({
      message,
      duration: 5000,
    });
    toast.present();
  }

  removeRecipe(recipeId: string) {
    this.removeItemsConfirm(this.itemsByRecipeId[recipeId]);
  }

  async removeItemsConfirm(items: ShoppingListItemSummary[]) {
    const confirmed = await this.confirmRemoveItems();
    if (confirmed) await this.removeItems(items);
  }

  async removeCompletedItemsConfirm() {
    const items = this.completedItems;
    const confirmed = await this.confirmRemoveItems();
    if (confirmed) {
      await this.removingCompletedItems.run(() => this.removeItems(items));
    }
  }

  private async confirmRemoveItems() {
    const header = await this.translate
      .get("pages.shoppingList.removeMultiple.header")
      .toPromise();
    const message = await this.translate
      .get("pages.shoppingList.removeMultiple.message")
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
    return role === "destructive";
  }

  async removeItems(items: ShoppingListItemSummary[]) {
    if (!this.shoppingList()) return;
    if (!items.length) return;

    const reference = crypto.randomUUID();
    this.reference = reference;

    const response =
      await this.serverActionsService.shoppingLists.deleteShoppingListItems({
        shoppingListId: this.shoppingListId,
        ids: items.map((el) => el.id),
        reference,
      });
    if (!response) return;

    this.loadList();

    const message = await this.translate
      .get("pages.shoppingList.removed", { itemCount: items.length })
      .toPromise();
    const undo = await this.translate
      .get("pages.shoppingList.removed.undo")
      .toPromise();

    const toast = await this.toastCtrl.create({
      message,
      duration: 5000,
      buttons: [
        {
          text: undo,
          handler: () => {
            this._addItems(
              items.map((el) => ({
                ...el,
                completed: false,
              })),
            );
          },
        },
      ],
    });
    toast.present();
  }

  async _addItems(
    items: {
      title: string;
      completed: boolean;
      recipeId: string | null;
    }[],
  ) {
    if (!this.shoppingList()) return;

    const sanitizedItems = items
      .map((el) => ({
        title: el.title.trim(),
        completed: el.completed,
        recipeId: el.recipeId,
      }))
      .filter((el) => el.title.length > 0);

    if (sanitizedItems.length === 0) return;

    const reference = crypto.randomUUID();
    this.reference = reference;

    const response =
      await this.serverActionsService.shoppingLists.createShoppingListItems({
        shoppingListId: this.shoppingListId,
        items: sanitizedItems,
        reference,
      });
    if (!response) return;

    this.loadList();
  }

  async newShoppingListItem(): Promise<void> {
    const modal = await this.modalCtrl.create({
      component: NewShoppingListItemModalPage,
    });
    modal.present();
    modal.onDidDismiss().then(({ data }) => {
      if (!data || !data.items) return;
      this._addItems(data.items);
    });
  }

  formatItemCreationDate(plainTextDate: string): string {
    return this.utilService.formatDate(plainTextDate, { now: true });
  }

  async presentPopover(event: Event): Promise<void> {
    const shoppingList = this.shoppingList();
    if (!shoppingList) return;

    const popover = await this.popoverCtrl.create({
      component: ShoppingListPopoverPage,
      componentProps: {
        shoppingListId: this.shoppingListId,
        shoppingList,
        shoppingListItems: this.shoppingListItems(),
        isOwner: this.me()?.id === shoppingList.user.id,
        setReference: (reference: string) => {
          this.reference = reference;
        },
      },
      event,
    });

    await popover.present();
    const { data } = await popover.onDidDismiss();
    if (!data) return;
    if (data.reference) this.reference = data.reference;
    if (data.doNotLoad) return;
    if (data.manage) {
      const modal = await this.modalCtrl.create({
        component: UpdateShoppingListModalPage,
        componentProps: {
          shoppingList,
        },
      });
      await modal.present();
      await modal.onDidDismiss();
    }
    if (data.reprocessOnly) {
      const shoppingListItems = this.shoppingListItems();
      if (shoppingListItems) {
        this.processList(shoppingListItems, shoppingList.categoryOrder);
      }
      return;
    }

    this.loadList();
  }

  openRecipe(id: string, event: MouseEvent): void {
    this.utilService.openRecipe(this.navCtrl, id, event);
  }

  parseCategoryTitle(title: string) {
    const i18nKey = getShoppingListCategoryI18nKey(title);
    if (i18nKey) return this.translate.instant(i18nKey);

    return title;
  }
}
