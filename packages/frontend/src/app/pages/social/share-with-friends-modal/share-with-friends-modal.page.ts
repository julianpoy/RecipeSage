import {
  ChangeDetectionStrategy,
  Component,
  Input,
  inject,
  type OnInit,
} from "@angular/core";
import {
  AlertController,
  IonAvatar,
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
  IonText,
  IonTitle,
  IonToolbar,
  ModalController,
  ToastController,
  type CheckboxCustomEvent,
  type RadioGroupCustomEvent,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import type { UserPublic } from "@recipesage/prisma";
import { addIcons } from "ionicons";
import {
  addOutline,
  calendarOutline,
  cartOutline,
  closeOutline,
  documentTextOutline,
  personAddOutline,
  pricetagOutline,
  shareSocialOutline,
} from "ionicons/icons";

import { LoadErrorComponent } from "../../../components/load-error/load-error.component";
import {
  SelectRecipesAndLabelsModalComponent,
  type RecipesAndLabelsSelection,
} from "../../../components/select-recipes-and-labels-modal/select-recipes-and-labels-modal.component";
import {
  SelectCollaborationsModalComponent,
  type CollaborationItem,
} from "../../../components/select-collaborations-modal/select-collaborations-modal.component";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { CollaborationsService } from "../../../services/collaborations.service";
import type { ErrorHandlers } from "../../../services/http-error-handler.service";
import { ServerActionsService } from "../../../services/server-actions.service";
import { UtilService } from "../../../services/util.service";
import type { RecipeShareTarget } from "../../../utils/RecipeShareTarget";
import type { ShareItem } from "../../../utils/ShareItem";
import type { ShareTarget } from "../../../utils/ShareTarget";
import { createBusyState } from "../../../utils/createBusyState";
import { formatNameList } from "../../../utils/formatNameList";
import { getRecipeShareTargetInput } from "../../../utils/getRecipeShareTargetInput";
import { AddFriendModalPage } from "../add-friend-modal/add-friend-modal.page";

interface Person {
  user: UserPublic;
  status: "friend" | "waiting" | "incoming";
}

@Component({
  standalone: true,
  selector: "page-share-with-friends-modal",
  templateUrl: "share-with-friends-modal.page.html",
  styleUrls: ["share-with-friends-modal.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    LoadErrorComponent,
    IonAvatar,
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
    IonText,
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
  private collaborationsService = inject(CollaborationsService);

  @Input() initialRecipientUserIds: string[] = [];
  @Input() initialTargets: ShareTarget[] = [];

  iconByItemType: Record<ShareItem["type"], string> = {
    LABEL: "pricetag-outline",
    RECIPE: "document-text-outline",
    SHOPPING_LIST: "cart-outline",
    MEAL_PLAN: "calendar-outline",
  };

  isSharingAllRecipes = false;
  items: ShareItem[] = [];

  loading = true;
  people?: Person[];
  selectedUserIds = new Set<string>();
  private allRecipesAccessKeyByUserId: Record<string, string> = {};
  private itemAccessKeyByUserId: Record<string, string> = {};

  private modal?: HTMLIonModalElement;
  accessLevel: "viewer" | "editor" = "viewer";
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
      personAddOutline,
      pricetagOutline,
      shareSocialOutline,
    });
  }

  ngOnInit() {
    for (const target of this.initialTargets) {
      if (target.type === "ALL_RECIPES") {
        this.isSharingAllRecipes = true;
      } else {
        this.items.push(target);
      }
    }
    this.selectedUserIds = new Set(this.initialRecipientUserIds);

    this.loadPeople();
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

  async loadPeople() {
    this.loading = true;
    const [friendships] = await Promise.all([
      this.serverActionsService.users.getMyFriends(),
      this.loadExistingAccess(),
    ]);
    this.loading = false;
    if (!friendships) return;

    const toPeople = (users: UserPublic[], status: Person["status"]) =>
      users
        .map((user) => ({ user, status }))
        .sort((a, b) => a.user.name.localeCompare(b.user.name));

    this.people = [
      ...toPeople(friendships.friends, "friend"),
      ...toPeople(friendships.incomingRequests, "incoming"),
      ...toPeople(friendships.outgoingRequests, "waiting"),
    ];
  }

  private async loadExistingAccess() {
    await Promise.all([
      this.loadAllRecipesAccess(),
      this.loadRecipeItemAccess(),
      this.loadCollaborationItemAccess(),
    ]);
  }

  private async loadCollaborationItemAccess() {
    const target = this.onlyInitialTarget;
    if (target?.type !== "SHOPPING_LIST" && target?.type !== "MEAL_PLAN") {
      return;
    }

    const collaborations = await this.collaborationsService.getCollaborations(
      this.ignoreErrors,
    );
    const sharedCollaboration = collaborations?.find(
      ({ id }) => id === target.id,
    );
    for (const { id } of sharedCollaboration?.collaboratorUsers ?? []) {
      this.itemAccessKeyByUserId[id] = "pages.shareWithFriends.alreadyShared";
    }
  }

  private async loadAllRecipesAccess() {
    const summary =
      await this.serverActionsService.recipeShares.getFriendSharingSummary(
        this.ignoreErrors,
      );
    for (const { userId, canEdit } of summary?.allRecipesSharedByMe ?? []) {
      this.allRecipesAccessKeyByUserId[userId] = canEdit
        ? "pages.shareWithFriends.alreadyAll.canEdit"
        : "pages.shareWithFriends.alreadyAll.canView";
    }
  }

  private async loadRecipeItemAccess() {
    const target = this.onlyInitialTarget;
    if (target?.type !== "LABEL" && target?.type !== "RECIPE") return;

    const recipients =
      await this.serverActionsService.recipeShares.getRecipeShareRecipients(
        target.type === "LABEL"
          ? { labelId: target.id }
          : { recipeId: target.id },
        this.ignoreErrors,
      );
    for (const { user, canEdit } of recipients ?? []) {
      this.itemAccessKeyByUserId[user.id] = canEdit
        ? "pages.shareWithFriends.alreadyThis.canEdit"
        : "pages.shareWithFriends.alreadyThis.canView";
    }
  }

  private get onlyInitialTarget(): ShareItem | undefined {
    const target = this.initialTargets.at(0);
    return this.initialTargets.length > 1 || target?.type === "ALL_RECIPES"
      ? undefined
      : target;
  }

  get recipeItems() {
    return this.items.filter(
      (item) => item.type === "LABEL" || item.type === "RECIPE",
    );
  }

  get collaborationItems() {
    return this.items.filter(
      (item) => item.type === "SHOPPING_LIST" || item.type === "MEAL_PLAN",
    );
  }

  get chosenItems() {
    return this.isSharingAllRecipes ? this.collaborationItems : this.items;
  }

  get hasChosenRecipes() {
    return this.isSharingAllRecipes || this.recipeItems.length > 0;
  }

  getExistingAccessKey(userId: string): string | undefined {
    const allRecipesAccessKey = this.hasChosenRecipes
      ? this.allRecipesAccessKeyByUserId[userId]
      : undefined;
    return (
      allRecipesAccessKey ??
      (this.hasOnlyInitialItem ? this.itemAccessKeyByUserId[userId] : undefined)
    );
  }

  private get hasOnlyInitialItem() {
    return (
      !this.isSharingAllRecipes &&
      this.items.length === 1 &&
      this.items[0].id === this.onlyInitialTarget?.id
    );
  }

  private get selectedPeople() {
    return (
      this.people?.filter((person) =>
        this.selectedUserIds.has(person.user.id),
      ) ?? []
    );
  }

  get canShare() {
    return (
      this.selectedPeople.length > 0 &&
      (this.isSharingAllRecipes || this.items.length > 0)
    );
  }

  get friends() {
    return this.people?.filter((person) => person.status === "friend") ?? [];
  }

  get areAllFriendsSelected() {
    return this.friends.every((person) =>
      this.selectedUserIds.has(person.user.id),
    );
  }

  onAllRecipesChange(event: CheckboxCustomEvent) {
    this.isSharingAllRecipes = event.detail.checked;
  }

  onAccessLevelChange(event: RadioGroupCustomEvent<"viewer" | "editor">) {
    this.accessLevel = event.detail.value;
  }

  removeItem(item: ShareItem) {
    this.items = this.items.filter((existing) => existing !== item);
  }

  async chooseRecipesAndLabels() {
    const { recipeItems, collaborationItems } = this;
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
      ...data.labels.map(({ id, title }): ShareItem => ({
        type: "LABEL",
        id,
        title,
      })),
      ...data.recipes.map(({ id, title }): ShareItem => ({
        type: "RECIPE",
        id,
        title,
      })),
      ...collaborationItems,
    ];
  }

  async chooseCollaborations() {
    const modal = await this.modalCtrl.create({
      component: SelectCollaborationsModalComponent,
      componentProps: {
        initialSelection: this.collaborationItems,
      },
    });
    await modal.present();

    const { data } = await modal.onDidDismiss<CollaborationItem[]>();
    if (!data) return;

    this.items = [...this.recipeItems, ...data];
  }

  togglePerson(userId: string, event: CheckboxCustomEvent) {
    if (event.detail.checked) {
      this.selectedUserIds.add(userId);
    } else {
      this.selectedUserIds.delete(userId);
    }
  }

  toggleAllFriends(event: CheckboxCustomEvent) {
    for (const { user } of this.friends) {
      if (event.detail.checked) {
        this.selectedUserIds.add(user.id);
      } else {
        this.selectedUserIds.delete(user.id);
      }
    }
  }

  async addPerson() {
    const modal = await this.modalCtrl.create({
      component: AddFriendModalPage,
    });
    await modal.present();

    const { data: addedUser } = await modal.onDidDismiss<UserPublic>();
    if (!addedUser) return;

    this.selectedUserIds.add(addedUser.id);
    await this.loadPeople();
  }

  async share() {
    if (!this.canShare) return;

    const { selectedPeople } = this;
    const message = await this.getSharedMessage(selectedPeople);
    const isShared = await this.sharing.run(() =>
      this.saveShares(selectedPeople),
    );
    if (!isShared) return;

    this.modal?.dismiss({ isShared: true }, "shared");
    const toast = await this.toastCtrl.create({
      message,
      duration: 5000,
    });
    toast.present();
  }

  private async saveShares(selectedPeople: Person[]): Promise<boolean> {
    for (const { user, status } of selectedPeople) {
      if (status !== "incoming") continue;
      const accepted = await this.serverActionsService.users.createFriendship({
        friendId: user.id,
      });
      if (!accepted) return false;
    }

    const recipientUserIds = selectedPeople.map((person) => person.user.id);
    const recipeTargets: RecipeShareTarget[] = this.isSharingAllRecipes
      ? [{ type: "ALL_RECIPES" }]
      : this.recipeItems;
    const { collaborationItems } = this;

    if (recipeTargets.length) {
      const saved =
        await this.serverActionsService.recipeShares.saveRecipeShares({
          recipientUserIds,
          targets: recipeTargets.map(getRecipeShareTargetInput),
          canEdit: this.accessLevel === "editor",
          keepEditAccess: true,
        });
      if (!saved) return false;
    }

    const failedItems: ShareItem[] = [];
    for (const item of collaborationItems) {
      const updated = await this.collaborationsService.updateCollaborators(
        item,
        { addUserIds: recipientUserIds },
      );
      if (!updated) failedItems.push(item);
    }
    if (!failedItems.length) return true;

    this.hasSharedSome =
      recipeTargets.length > 0 ||
      failedItems.length < collaborationItems.length ||
      this.hasSharedSome;
    this.isSharingAllRecipes = false;
    this.items = failedItems;
    return false;
  }

  private async getSharedMessage(selectedPeople: Person[]): Promise<string> {
    const formatNames = (people: Person[]) =>
      formatNameList(
        people.map((person) => person.user.name),
        this.utilService.getCurrentLocale(),
      );
    const waitingPeople = this.hasChosenRecipes
      ? selectedPeople.filter((person) => person.status === "waiting")
      : [];

    return waitingPeople.length
      ? await this.translate
          .get("pages.shareWithFriends.sharedWaiting", {
            names: formatNames(waitingPeople),
          })
          .toPromise()
      : await this.translate
          .get("pages.shareWithFriends.shared", {
            names: formatNames(selectedPeople),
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
