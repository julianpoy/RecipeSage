import { Component, inject, ChangeDetectionStrategy } from "@angular/core";
import { Router } from "@angular/router";
import { NavController, ModalController } from "@ionic/angular";

import { IS_SELFHOST } from "../../../../environments/environment";

import type { UserPublic } from "@recipesage/prisma";
import { ServerActionsService } from "../../../services/server-actions.service";
import { WebsocketService } from "../../../services/websocket.service";
import { EventName, EventService } from "../../../services/event.service";
import { SharingService } from "../../../services/sharing/sharing.service";
import { SharingModalsService } from "../../../services/sharing/sharing-modals.service";
import { RouteMap } from "../../../services/util.service";
import { AddFriendModalPage } from "../add-friend-modal/add-friend-modal.page";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { createBusyStateById } from "../../../utils/createBusyStateById";
import type { ShoppingListOrMealPlan } from "../../../utils/sharing/ShoppingListOrMealPlan";
import { getProfilePath } from "../../../utils/getProfilePath";
import { NullStateComponent } from "../../../components/null-state/null-state.component";
import { LoadErrorComponent } from "../../../components/load-error/load-error.component";
import { SelfhostWarningItemComponent } from "../../../components/selfhost-warning-item/selfhost-warning-item.component";
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonMenuButton,
  IonBackButton,
  IonTitle,
  IonContent,
  IonIcon,
  IonLabel,
  IonButton,
  IonItem,
  IonAvatar,
  IonList,
  IonItemGroup,
  IonListHeader,
  IonSpinner,
  IonBadge,
  IonText,
} from "@ionic/angular";
import {
  banOutline,
  chatbubblesOutline,
  mailOutline,
  personAddOutline,
  shareSocialOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "page-people",
  templateUrl: "people.page.html",
  styleUrls: ["people.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    NullStateComponent,
    LoadErrorComponent,
    SelfhostWarningItemComponent,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonMenuButton,
    IonBackButton,
    IonTitle,
    IonContent,
    IonIcon,
    IonLabel,
    IonButton,
    IonItem,
    IonAvatar,
    IonList,
    IonItemGroup,
    IonListHeader,
    IonSpinner,
    IonBadge,
    IonText,
  ],
})
export class PeoplePage {
  constructor() {
    addIcons({
      banOutline,
      chatbubblesOutline,
      mailOutline,
      personAddOutline,
      shareSocialOutline,
    });

    if (this.router.currentNavigation()?.extras.state?.showBack) {
      this.showBack = true;
    }
  }

  navCtrl = inject(NavController);
  router = inject(Router);
  modalCtrl = inject(ModalController);
  serverActionsService = inject(ServerActionsService);
  websocketService = inject(WebsocketService);
  private sharingService = inject(SharingService);
  private sharingModalsService = inject(SharingModalsService);
  events = inject(EventService);

  showBack = false;
  defaultBackHref: string = RouteMap.MorePage.getPath();
  isSelfHost = IS_SELFHOST;

  private meQuery = this.serverActionsService.users.getMeAsSignal();
  me = this.meQuery.value;

  private friendshipsQuery =
    this.serverActionsService.users.getMyFriendsAsSignal();
  friendships = this.friendshipsQuery.value;
  friendshipsStatus = this.friendshipsQuery.status;
  acceptingFriend = createBusyStateById();
  removingFriend = createBusyStateById();
  inboxCount?: number;
  showBlockedUsersItem = false;
  private recipesSharedByMeUserIds = new Set<string>();
  private recipesSharedWithMeUserIds = new Set<string>();
  private listsAndPlans: ShoppingListOrMealPlan[] = [];
  sharedByMeUserIds = new Set<string>();
  sharedWithMeUserIds = new Set<string>();
  private listAndPlanUsers: UserPublic[] = [];

  ionViewWillEnter() {
    this.load();

    this.websocketService.on(
      "friendships:updated",
      this.loadFriendshipsAndBlockedUsersItem,
    );
    this.websocketService.on("recipeshares:updated", this.loadRecipeShares);
    this.websocketService.on(
      "connected",
      this.loadFriendshipsAndBlockedUsersItem,
    );
    this.events.subscribe(
      EventName.ApplicationMultitaskingResumed,
      this.loadFriendshipsAndBlockedUsersItem,
    );
  }

  ionViewWillLeave() {
    this.websocketService.off(
      "friendships:updated",
      this.loadFriendshipsAndBlockedUsersItem,
    );
    this.websocketService.off("recipeshares:updated", this.loadRecipeShares);
    this.websocketService.off(
      "connected",
      this.loadFriendshipsAndBlockedUsersItem,
    );
    this.events.unsubscribe(
      EventName.ApplicationMultitaskingResumed,
      this.loadFriendshipsAndBlockedUsersItem,
    );
  }

  loadFriendshipsAndBlockedUsersItem = () => {
    this.loadFriendships();
    this.loadRecipeShares();
    this.loadShoppingListsAndMealPlans();
    this.loadShowBlockedUsersItem();
  };

  load() {
    this.meQuery.refresh();

    this.loadFriendshipsAndBlockedUsersItem();
    this.loadInboxCount();
  }

  loadFriendships = () => this.friendshipsQuery.refresh();

  loadRecipeShares = async () => {
    const recipeShares =
      await this.serverActionsService.recipeShares.getRecipeShares(
        {},
        {
          "*": () => {},
        },
      );
    if (!recipeShares) return;

    this.recipesSharedByMeUserIds = new Set(
      recipeShares.sharedByMe.map(({ recipientUser }) => recipientUser.id),
    );
    this.recipesSharedWithMeUserIds = new Set(
      recipeShares.sharedWithMe.map(({ ownerUser }) => ownerUser.id),
    );
    this.updateSharingUsers();
  };

  loadShoppingListsAndMealPlans = async () => {
    const listsAndPlans =
      await this.sharingService.getShoppingListsAndMealPlans({
        "*": () => {},
      });
    if (!listsAndPlans) return;

    this.listsAndPlans = listsAndPlans;
    this.updateSharingUsers();
  };

  private updateSharingUsers() {
    const sharedByMe = this.listsAndPlans
      .filter((listOrPlan) => listOrPlan.isMine)
      .flatMap((listOrPlan) => listOrPlan.collaboratorUsers);
    const sharedWithMe = this.listsAndPlans
      .filter((listOrPlan) => !listOrPlan.isMine)
      .map((listOrPlan) => listOrPlan.ownerUser);

    this.sharedByMeUserIds = new Set([
      ...this.recipesSharedByMeUserIds,
      ...sharedByMe.map((user) => user.id),
    ]);
    this.sharedWithMeUserIds = new Set([
      ...this.recipesSharedWithMeUserIds,
      ...sharedWithMe.map((user) => user.id),
    ]);
    this.listAndPlanUsers = [
      ...new Map(
        [...sharedByMe, ...sharedWithMe].map((user) => [user.id, user]),
      ).values(),
    ].sort((a, b) => a.name.localeCompare(b.name));
  }

  get otherSharingUsers() {
    const friendships = this.friendships();
    if (!friendships) return [];

    const listedUserIds = new Set(
      [
        ...friendships.friends,
        ...friendships.incomingRequests,
        ...friendships.outgoingRequests,
      ].map((user) => user.id),
    );
    return this.listAndPlanUsers.filter((user) => !listedUserIds.has(user.id));
  }

  async loadShowBlockedUsersItem() {
    const blockedUsers =
      await this.serverActionsService.users.getMyBlockedUsers({
        "*": () => {},
      });
    this.showBlockedUsersItem = !blockedUsers || blockedUsers.length > 0;
  }

  async loadInboxCount() {
    const response = await this.serverActionsService.recipes.getRecipeCount({
      folder: "inbox",
    });
    if (!response) return;
    this.inboxCount = response.count;
  }

  goToMessages() {
    this.navCtrl.navigateForward(RouteMap.MessagesPage.getPath(), {
      state: { showBack: true },
    });
  }

  goToInbox() {
    this.navCtrl.navigateForward(RouteMap.HomePage.getPath("inbox"));
  }

  goToBlockedUsers() {
    this.navCtrl.navigateForward(RouteMap.BlockedUsersPage.getPath());
  }

  async share() {
    if (await this.sharingModalsService.openShareWithFriends()) this.load();
  }

  async addFriend() {
    const modal = await this.modalCtrl.create({
      component: AddFriendModalPage,
    });
    await modal.present();

    const { data: addedUser } = await modal.onDidDismiss<UserPublic>();
    if (addedUser) this.open(addedUser);
  }

  isUpdatingFriend(friendId: string) {
    return (
      this.acceptingFriend.isBusy(friendId) ||
      this.removingFriend.isBusy(friendId)
    );
  }

  async acceptFriend(friend: UserPublic) {
    if (this.isUpdatingFriend(friend.id)) return;

    const response = await this.acceptingFriend.run(friend.id, () =>
      this.serverActionsService.users.createFriendship({ friendId: friend.id }),
    );
    if (response) this.open(friend);
  }

  async deleteFriend(friendId: string) {
    if (this.isUpdatingFriend(friendId)) return;

    await this.removingFriend.run(friendId, () =>
      this.serverActionsService.users.deleteFriendship({ friendId }),
    );
    this.load();
  }

  open(user: UserPublic) {
    this.navCtrl.navigateForward(getProfilePath(user));
  }

  editProfile() {
    this.navCtrl.navigateForward(RouteMap.MyProfilePage.getPath());
  }
}
