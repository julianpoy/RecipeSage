import { Component, inject, ChangeDetectionStrategy } from "@angular/core";
import { Router } from "@angular/router";
import {
  ToastController,
  AlertController,
  NavController,
  ModalController,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";

import { IS_SELFHOST } from "../../../../environments/environment";

import type { UserPublic } from "@recipesage/prisma";
import { RemoveFriendService } from "../../../services/remove-friend.service";
import { ServerActionsService } from "../../../services/server-actions.service";
import { WebsocketService } from "../../../services/websocket.service";
import { EventName, EventService } from "../../../services/event.service";
import { UtilService, RouteMap } from "../../../services/util.service";
import { AddFriendModalPage } from "../add-friend-modal/add-friend-modal.page";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { createBusyStateById } from "../../../utils/createBusyStateById";
import { IS_NATIVE_IOS } from "../../../utils/isNativeIOS";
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
  IonFab,
  IonFabButton,
  IonSpinner,
  IonBadge,
} from "@ionic/angular";
import {
  addOutline,
  banOutline,
  chatbubblesOutline,
  mailOutline,
  peopleOutline,
  personCircleOutline,
  searchOutline,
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
    IonFab,
    IonFabButton,
    IonSpinner,
    IonBadge,
  ],
})
export class PeoplePage {
  constructor() {
    addIcons({
      addOutline,
      banOutline,
      chatbubblesOutline,
      mailOutline,
      peopleOutline,
      personCircleOutline,
      searchOutline,
      shareSocialOutline,
    });

    if (this.router.currentNavigation()?.extras.state?.showBack) {
      this.showBack = true;
    }
  }

  navCtrl = inject(NavController);
  router = inject(Router);
  translate = inject(TranslateService);
  toastCtrl = inject(ToastController);
  alertCtrl = inject(AlertController);
  modalCtrl = inject(ModalController);
  utilService = inject(UtilService);
  serverActionsService = inject(ServerActionsService);
  websocketService = inject(WebsocketService);
  private removeFriendService = inject(RemoveFriendService);
  events = inject(EventService);

  isNativeIOS = IS_NATIVE_IOS;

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

  ionViewWillEnter() {
    this.load();

    this.websocketService.on(
      "friendships:updated",
      this.loadFriendshipsAndBlockedUsersItem,
    );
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
    this.loadShowBlockedUsersItem();
  };

  load() {
    this.meQuery.refresh();

    this.loadFriendships();

    this.loadInboxCount();
    this.loadShowBlockedUsersItem();
  }

  loadFriendships = () => this.friendshipsQuery.refresh();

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

  goToSharing() {
    this.navCtrl.navigateForward(RouteMap.SharingPage.getPath());
  }

  goToBlockedUsers() {
    this.navCtrl.navigateForward(RouteMap.BlockedUsersPage.getPath());
  }

  async findProfile() {
    if (!this.me()?.enableProfile) {
      const header = await this.translate
        .get("pages.people.setup.header")
        .toPromise();
      const message = await this.translate
        .get("pages.people.setup.message")
        .toPromise();
      const cancel = await this.translate.get("generic.cancel").toPromise();
      const setup = await this.translate
        .get("pages.people.setup.confirm")
        .toPromise();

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
            text: setup,
            handler: () => {
              this.editProfile();
            },
          },
        ],
      });
      alert.present();
      return;
    }

    const modal = await this.modalCtrl.create({
      component: AddFriendModalPage,
    });
    modal.present();
    modal.onDidDismiss().then(() => {
      this.load();
    });
  }

  isUpdatingFriend(friendId: string) {
    return (
      this.acceptingFriend.isBusy(friendId) ||
      this.removingFriend.isBusy(friendId)
    );
  }

  async addFriend(friendId: string) {
    if (this.isUpdatingFriend(friendId)) return;

    await this.acceptingFriend.run(friendId, () =>
      this.serverActionsService.users.createFriendship({ friendId }),
    );
    this.load();
  }

  async unfriend(friend: UserPublic) {
    if (!(await this.removeFriendService.confirmRemoveFriend(friend.name))) {
      return;
    }
    await this.deleteFriend(friend.id);
  }

  async deleteFriend(friendId: string) {
    if (this.isUpdatingFriend(friendId)) return;

    await this.removingFriend.run(friendId, () =>
      this.serverActionsService.users.deleteFriendship({ friendId }),
    );
    this.load();
  }

  async openProfile(handle: string | null) {
    if (!handle) return;
    this.navCtrl.navigateForward(RouteMap.ProfilePage.getPath(`@${handle}`));
  }

  async editProfile() {
    this.navCtrl.navigateForward(RouteMap.MyProfilePage.getPath());
  }
}
