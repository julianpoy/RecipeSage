import {
  ChangeDetectionStrategy,
  Component,
  Input,
  inject,
  type OnInit,
} from "@angular/core";
import {
  AlertController,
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
  IonRadio,
  IonRadioGroup,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ModalController,
  ToastController,
  type CheckboxCustomEvent,
  type RadioGroupCustomEvent,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import type { RecipeShareSummary } from "@recipesage/prisma";
import { addIcons } from "ionicons";
import {
  addOutline,
  calendarOutline,
  cartOutline,
  closeOutline,
  documentTextOutline,
  pricetagOutline,
  shareSocialOutline,
} from "ionicons/icons";

import {
  SelectRecipesAndLabelsModalComponent,
  type RecipesAndLabelsSelection,
} from "../../../components/sharing/select-recipes-and-labels-modal/select-recipes-and-labels-modal.component";
import { SelectShoppingListsAndMealPlansModalComponent } from "../../../components/sharing/select-shopping-lists-and-meal-plans-modal/select-shopping-lists-and-meal-plans-modal.component";
import { SelectUsersToShareWithComponent } from "../../../components/sharing/select-users-to-share-with/select-users-to-share-with.component";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import type { ErrorHandlers } from "../../../services/http-error-handler.service";
import { ServerActionsService } from "../../../services/server-actions.service";
import { SharingService } from "../../../services/sharing/sharing.service";
import { UtilService } from "../../../services/util.service";
import type { ShoppingListOrMealPlanReference } from "../../../utils/sharing/ShoppingListOrMealPlanReference";
import type { ShareableRecipes } from "../../../utils/sharing/ShareableRecipes";
import type { ShareableItem } from "../../../utils/sharing/ShareableItem";
import type { UserToShareWith } from "../../../utils/sharing/UserToShareWith";
import type { ShareableContent } from "../../../utils/sharing/ShareableContent";
import { createBusyState } from "../../../utils/createBusyState";
import { formatNameList } from "../../../utils/formatNameList";

@Component({
  standalone: true,
  selector: "page-share-with-friends-modal",
  templateUrl: "share-with-friends-modal.page.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    SelectUsersToShareWithComponent,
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
    IonRadio,
    IonRadioGroup,
    IonSpinner,
    IonTitle,
    IonToolbar,
  ],
})
export class ShareWithFriendsModalPage implements OnInit {
  private alertCtrl = inject(AlertController);
  private modalCtrl = inject(ModalController);
  private toastCtrl = inject(ToastController);
  private translate = inject(TranslateService);
  private utilService = inject(UtilService);
  private serverActionsService = inject(ServerActionsService);
  private sharingService = inject(SharingService);

  @Input() initialUserIds: string[] = [];
  @Input() initialContent: ShareableContent[] = [];

  iconByItemType: Record<ShareableItem["type"], string> = {
    LABEL: "pricetag-outline",
    RECIPE: "document-text-outline",
    SHOPPING_LIST: "cart-outline",
    MEAL_PLAN: "calendar-outline",
  };

  isSharingAllRecipes = false;
  items: ShareableItem[] = [];

  selectedUsers: UserToShareWith[] = [];
  private allRecipesAccessKeyByUserId: Record<string, string> = {};
  private itemAccessKeyByUserId: Record<string, string> = {};

  private modal?: HTMLIonModalElement;
  accessLevel: RecipeShareSummary["accessLevel"] = "VIEWER";
  sharing = createBusyState();
  private hasSharedSome = false;
  private ignoreErrors: ErrorHandlers = {
    "*": () => {},
  };

  constructor() {
    addIcons({
      addOutline,
      calendarOutline,
      cartOutline,
      closeOutline,
      documentTextOutline,
      pricetagOutline,
      shareSocialOutline,
    });
  }

  ngOnInit() {
    for (const content of this.initialContent) {
      if (content.type === "ALL_RECIPES") {
        this.isSharingAllRecipes = true;
      } else {
        this.items.push(content);
      }
    }
    this.loadExistingAccess();
  }

  async ionViewDidEnter() {
    this.modal = await this.modalCtrl.getTop();
    if (!this.modal) return;

    this.modal.canDismiss = async (_data, role) => {
      if (role === "shared" || role === "closed") return true;
      this.close();
      return false;
    };
  }

  private async loadExistingAccess() {
    await Promise.all([this.loadAllRecipesAccess(), this.loadItemAccess()]);
  }

  private async loadAllRecipesAccess() {
    const response =
      await this.serverActionsService.recipeShares.getRecipeShares(
        { type: "ALL_RECIPES", direction: "sharedByMe" },
        this.ignoreErrors,
      );
    for (const { accessLevel, recipientUser } of response?.sharedByMe ?? []) {
      this.allRecipesAccessKeyByUserId[recipientUser.id] =
        accessLevel === "EDITOR"
          ? "pages.shareWithFriends.alreadyAll.canEdit"
          : "pages.shareWithFriends.alreadyAll.canView";
    }
  }

  private async loadItemAccess() {
    const item = this.onlyInitialItem;
    if (!item) return;

    const usersWithAccess = await this.sharingService.getUsersWithAccess(
      item,
      this.ignoreErrors,
    );
    const isListOrPlan =
      item.type === "SHOPPING_LIST" || item.type === "MEAL_PLAN";
    for (const { user, canEdit } of usersWithAccess ?? []) {
      if (isListOrPlan) {
        this.itemAccessKeyByUserId[user.id] =
          "pages.shareWithFriends.alreadyShared";
        continue;
      }
      this.itemAccessKeyByUserId[user.id] = canEdit
        ? "pages.shareWithFriends.alreadyThis.canEdit"
        : "pages.shareWithFriends.alreadyThis.canView";
    }
  }

  private get onlyInitialItem(): ShareableItem | undefined {
    const content = this.initialContent.at(0);
    return this.initialContent.length > 1 || content?.type === "ALL_RECIPES"
      ? undefined
      : content;
  }

  get recipeItems() {
    return this.items.filter(
      (item) => item.type === "LABEL" || item.type === "RECIPE",
    );
  }

  get listsAndPlans() {
    return this.items.filter(
      (item) => item.type === "SHOPPING_LIST" || item.type === "MEAL_PLAN",
    );
  }

  get chosenItems() {
    return this.isSharingAllRecipes ? this.listsAndPlans : this.items;
  }

  get hasChosenRecipes() {
    return this.isSharingAllRecipes || this.recipeItems.length > 0;
  }

  getExistingAccessKey = (userId: string): string | undefined => {
    const allRecipesAccessKey = this.hasChosenRecipes
      ? this.allRecipesAccessKeyByUserId[userId]
      : undefined;
    return (
      allRecipesAccessKey ??
      (this.hasOnlyInitialItem ? this.itemAccessKeyByUserId[userId] : undefined)
    );
  };

  private get hasOnlyInitialItem() {
    return (
      !this.isSharingAllRecipes &&
      this.items.length === 1 &&
      this.items[0].id === this.onlyInitialItem?.id
    );
  }

  get canShare() {
    return (
      this.selectedUsers.length > 0 &&
      (this.isSharingAllRecipes || this.items.length > 0)
    );
  }

  onAllRecipesChange(event: CheckboxCustomEvent) {
    this.isSharingAllRecipes = event.detail.checked;
  }

  onAccessLevelChange(
    event: RadioGroupCustomEvent<RecipeShareSummary["accessLevel"]>,
  ) {
    this.accessLevel = event.detail.value;
  }

  removeItem(item: ShareableItem) {
    this.items = this.items.filter((existing) => existing !== item);
  }

  async chooseRecipesAndLabels() {
    const { recipeItems, listsAndPlans } = this;
    const modal = await this.modalCtrl.create({
      component: SelectRecipesAndLabelsModalComponent,
      componentProps: {
        initialSelection: {
          labels: recipeItems.filter((item) => item.type === "LABEL"),
          recipes: recipeItems.filter((item) => item.type === "RECIPE"),
        },
      },
    });
    await modal.present();

    const { data } = await modal.onDidDismiss<RecipesAndLabelsSelection>();
    if (!data) return;

    this.items = [
      ...data.labels.map(({ id, title }): ShareableItem => ({
        type: "LABEL",
        id,
        title,
      })),
      ...data.recipes.map(({ id, title }): ShareableItem => ({
        type: "RECIPE",
        id,
        title,
      })),
      ...listsAndPlans,
    ];
  }

  async chooseShoppingListsAndMealPlans() {
    const modal = await this.modalCtrl.create({
      component: SelectShoppingListsAndMealPlansModalComponent,
      componentProps: {
        initialSelection: this.listsAndPlans,
      },
    });
    await modal.present();

    const { data } =
      await modal.onDidDismiss<ShoppingListOrMealPlanReference[]>();
    if (!data) return;

    this.items = [...this.recipeItems, ...data];
  }

  async share() {
    if (!this.canShare) return;

    const { selectedUsers } = this;
    const message = await this.getSharedMessage(selectedUsers);
    const isShared = await this.sharing.run(() =>
      this.saveShares(selectedUsers),
    );
    if (!isShared) return;

    this.modal?.dismiss({ isShared: true }, "shared");
    const toast = await this.toastCtrl.create({
      message,
      duration: 5000,
    });
    toast.present();
  }

  private async saveShares(selectedUsers: UserToShareWith[]): Promise<boolean> {
    const areRequestsAccepted =
      await this.sharingService.acceptFriendRequests(selectedUsers);
    if (!areRequestsAccepted) return false;

    const userIdsToShareWith = selectedUsers.map(
      (userToShareWith) => userToShareWith.user.id,
    );
    const shareableRecipes: ShareableRecipes[] = this.isSharingAllRecipes
      ? [{ type: "ALL_RECIPES" }]
      : this.recipeItems;
    const { listsAndPlans } = this;

    if (
      shareableRecipes.length &&
      !(await this.sharingService.shareRecipes({
        userIdsToShareWith,
        shareableRecipes,
        accessLevel: this.accessLevel,
      }))
    ) {
      return false;
    }

    const failedItems: ShareableItem[] = [];
    for (const item of listsAndPlans) {
      const updated = await this.sharingService.updateCollaborators(item, {
        addUserIds: userIdsToShareWith,
      });
      if (!updated) failedItems.push(item);
    }
    if (!failedItems.length) return true;

    this.hasSharedSome =
      shareableRecipes.length > 0 ||
      failedItems.length < listsAndPlans.length ||
      this.hasSharedSome;
    this.isSharingAllRecipes = false;
    this.items = failedItems;
    return false;
  }

  private async getSharedMessage(
    selectedUsers: UserToShareWith[],
  ): Promise<string> {
    const formatNames = (usersToShareWith: UserToShareWith[]) =>
      formatNameList(
        usersToShareWith.map((userToShareWith) => userToShareWith.user.name),
        this.utilService.getCurrentLocale(),
      );
    const usersWithoutAnswer = this.hasChosenRecipes
      ? selectedUsers.filter(
          (userToShareWith) => userToShareWith.status === "requestSent",
        )
      : [];

    return usersWithoutAnswer.length
      ? await this.translate
          .get("pages.shareWithFriends.sharedWaiting", {
            names: formatNames(usersWithoutAnswer),
          })
          .toPromise()
      : await this.translate
          .get("pages.shareWithFriends.shared", {
            names: formatNames(selectedUsers),
          })
          .toPromise();
  }

  async close() {
    if (this.sharing.busy()) return;
    if (this.canShare && !(await this.confirmClose())) return;
    this.modal?.dismiss({ isShared: this.hasSharedSome }, "closed");
  }

  private async confirmClose() {
    const header = await this.translate
      .get("pages.shareWithFriends.discard.header")
      .toPromise();
    const message = await this.translate
      .get("pages.shareWithFriends.discard.message")
      .toPromise();
    const goBack = await this.translate
      .get("pages.shareWithFriends.discard.goBack")
      .toPromise();
    const close = await this.translate.get("generic.close").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: goBack,
          role: "cancel",
        },
        {
          text: close,
          role: "confirm",
        },
      ],
    });
    await alert.present();

    const { role } = await alert.onDidDismiss();
    return role === "confirm";
  }
}
