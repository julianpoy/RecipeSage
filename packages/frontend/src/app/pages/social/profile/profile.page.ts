import { Component, inject, ChangeDetectionStrategy } from "@angular/core";
import { ActivatedRoute } from "@angular/router";
import {
  ToastController,
  AlertController,
  NavController,
  ModalController,
  PopoverController,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";

import { IS_SELFHOST } from "../../../../environments/environment";

import type { RecipeShareSummary } from "@recipesage/prisma";
import { RemoveFriendService } from "../../../services/remove-friend.service";
import { getRecipeSharePath } from "../../../utils/getRecipeSharePath";
import { ServerActionsService } from "../../../services/server-actions.service";
import { createBusyState } from "../../../utils/createBusyState";
import type { RouterOutputs } from "../../../services/server-actions/actions-base";
import { WebsocketService } from "../../../services/websocket.service";
import { EventName, EventService } from "../../../services/event.service";
import { UtilService, RouteMap } from "../../../services/util.service";
import { ImageViewerComponent } from "../../../modals/image-viewer/image-viewer.component";
import { NewMessageModalPage } from "../../messaging-components/new-message-modal/new-message-modal.page";
import { ShareProfileModalPage } from "../share-profile-modal/share-profile-modal.page";
import { AuthPage } from "../../auth/auth.page";
import {
  UserActionsPopoverPage,
  UserActionsPopoverAction,
} from "../user-actions-popover/user-actions-popover.page";
import { BlockAndReportUserService } from "../../../services/block-and-report-user.service";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { NullStateComponent } from "../../../components/null-state/null-state.component";
import { SelfhostWarningItemComponent } from "../../../components/selfhost-warning-item/selfhost-warning-item.component";
import {
  FeatureFlagService,
  FeatureFlagKeys,
} from "../../../services/feature-flag.service";
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonMenuButton,
  IonBackButton,
  IonTitle,
  IonContent,
  IonThumbnail,
  IonItem,
  IonIcon,
  IonLabel,
  IonList,
  IonAvatar,
  IonFooter,
  IonButton,
  IonSpinner,
} from "@ionic/angular";
import {
  bookmarksOutline,
  compassOutline,
  folderOutline,
  keyOutline,
  mailOutline,
  optionsOutline,
  pricetagOutline,
  shareSocialOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "page-profile",
  templateUrl: "profile.page.html",
  styleUrls: ["profile.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    NullStateComponent,
    SelfhostWarningItemComponent,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonMenuButton,
    IonBackButton,
    IonTitle,
    IonContent,
    IonThumbnail,
    IonItem,
    IonIcon,
    IonLabel,
    IonList,
    IonAvatar,
    IonFooter,
    IonButton,
    IonSpinner,
  ],
})
export class ProfilePage {
  navCtrl = inject(NavController);
  translate = inject(TranslateService);
  route = inject(ActivatedRoute);
  toastCtrl = inject(ToastController);
  alertCtrl = inject(AlertController);
  modalCtrl = inject(ModalController);
  utilService = inject(UtilService);
  serverActionsService = inject(ServerActionsService);
  featureFlagService = inject(FeatureFlagService);
  popoverCtrl = inject(PopoverController);
  blockAndReportUserService = inject(BlockAndReportUserService);
  websocketService = inject(WebsocketService);
  private removeFriendService = inject(RemoveFriendService);
  events = inject(EventService);

  defaultBackHref: string = RouteMap.PeoplePage.getPath();
  isSelfHost = IS_SELFHOST;
  enableDiscover =
    this.featureFlagService.flags[FeatureFlagKeys.EnableDiscover];

  handle: string = "";
  profile?: RouterOutputs["users"]["getUserProfileByHandle"];
  profileItems: RouterOutputs["users"]["getVisibleUserProfileItems"] = [];
  sharedWithMe: RecipeShareSummary[] = [];
  publishedRecipes: RouterOutputs["discover"]["getDiscoverRecipesByAuthor"]["recipes"] =
    [];
  incomingFriendship = false;
  outgoingFriendship = false;
  isBlockedByMe = false;
  addingFriend = createBusyState();
  deletingFriend = createBusyState();
  unblocking = createBusyState();

  private meQuery = this.serverActionsService.users.getMeAsSignal({
    401: () => {},
  });
  me = this.meQuery.value;

  constructor() {
    addIcons({
      bookmarksOutline,
      compassOutline,
      folderOutline,
      keyOutline,
      mailOutline,
      optionsOutline,
      pricetagOutline,
      shareSocialOutline,
    });
    this.applyRouteParams();
  }

  private applyRouteParams() {
    const handle = this.route.snapshot.paramMap.get("handle")?.substring(1);

    if (!handle) {
      this.navCtrl.navigateRoot(RouteMap.PeoplePage.getPath());
      return;
    }

    this.handle = handle;
  }

  async profileDisabledError() {
    const header = await this.translate
      .get("pages.profile.disabled.header")
      .toPromise();
    const message = await this.translate
      .get("pages.profile.disabled.message")
      .toPromise();
    const okay = await this.translate.get("generic.okay").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: okay,
          handler: () => {
            this.navCtrl.navigateRoot(RouteMap.PeoplePage.getPath());
          },
        },
      ],
    });
    alert.present();
  }

  ionViewWillEnter() {
    const snapshotHandle = this.route.snapshot.paramMap
      .get("handle")
      ?.substring(1);
    if (snapshotHandle && snapshotHandle !== this.handle) {
      this.applyRouteParams();
      this.profile = undefined;
      this.publishedRecipes = [];
      this.profileItems = [];
      this.sharedWithMe = [];
      this.incomingFriendship = false;
      this.outgoingFriendship = false;
      this.isBlockedByMe = false;
    }

    if (!this.handle) return;

    this.meQuery.refresh();
    this.load();

    this.websocketService.on(
      "friendships:updated",
      this.loadFriendshipStateAndProfileItems,
    );
    this.websocketService.on(
      "recipeshares:updated",
      this.loadFriendshipStateAndProfileItems,
    );
    this.websocketService.on(
      "connected",
      this.loadFriendshipStateAndProfileItems,
    );
    this.events.subscribe(
      EventName.ApplicationMultitaskingResumed,
      this.loadFriendshipStateAndProfileItems,
    );
  }

  ionViewWillLeave() {
    this.websocketService.off(
      "friendships:updated",
      this.loadFriendshipStateAndProfileItems,
    );
    this.websocketService.off(
      "recipeshares:updated",
      this.loadFriendshipStateAndProfileItems,
    );
    this.websocketService.off(
      "connected",
      this.loadFriendshipStateAndProfileItems,
    );
    this.events.unsubscribe(
      EventName.ApplicationMultitaskingResumed,
      this.loadFriendshipStateAndProfileItems,
    );
  }

  loadFriendshipStateAndProfileItems = async () => {
    const profileId = this.profile?.id;
    if (!profileId) return;

    const [friends, blockedUsers, items, recipeShares] = await Promise.all([
      this.serverActionsService.users.getMyFriends(),
      this.serverActionsService.users.getMyBlockedUsers(),
      this.serverActionsService.users.getVisibleUserProfileItems({
        userId: profileId,
      }),
      this.serverActionsService.recipeShares.getRecipeShares(),
    ]);
    if (this.profile?.id !== profileId) return;

    if (friends) this.applyFriendshipState(friends, profileId);
    if (blockedUsers) {
      this.isBlockedByMe = blockedUsers.some(
        (blockedUser) => blockedUser.id === profileId,
      );
    }
    if (items) this.profileItems = items;
    this.applyRecipeShares(recipeShares, profileId);
  };

  private applyRecipeShares(
    recipeShares: RouterOutputs["recipeShares"]["getRecipeShares"] | undefined,
    profileId: string,
  ) {
    this.sharedWithMe =
      recipeShares?.sharedWithMe.filter(
        (recipeShare) => recipeShare.ownerUser.id === profileId,
      ) ?? [];
  }

  applyFriendshipState(
    friends: RouterOutputs["users"]["getMyFriends"] | undefined,
    profileId: string,
  ) {
    this.incomingFriendship = false;
    this.outgoingFriendship = false;
    if (!friends) return;

    const isFriend = friends.friends.some((friend) => friend.id === profileId);
    this.incomingFriendship =
      isFriend ||
      friends.incomingRequests.some((friend) => friend.id === profileId);
    this.outgoingFriendship =
      isFriend ||
      friends.outgoingRequests.some((friend) => friend.id === profileId);
  }

  async load() {
    const profileResponse =
      await this.serverActionsService.users.getUserProfileByHandle(
        { handle: this.handle },
        {
          404: () => this.profileDisabledError(),
        },
      );

    if (!profileResponse) return;

    const loggedIn = this.isLoggedIn();
    const [items, friends, blockedUsers, recipeShares, publishedRecipes] =
      await Promise.all([
        this.serverActionsService.users.getVisibleUserProfileItems({
          userId: profileResponse.id,
        }),
        loggedIn
          ? this.serverActionsService.users.getMyFriends()
          : Promise.resolve(undefined),
        loggedIn
          ? this.serverActionsService.users.getMyBlockedUsers()
          : Promise.resolve(undefined),
        loggedIn
          ? this.serverActionsService.recipeShares.getRecipeShares()
          : Promise.resolve(undefined),
        this.enableDiscover
          ? this.serverActionsService.discover.getDiscoverRecipesByAuthor({
              authorId: profileResponse.id,
            })
          : Promise.resolve(undefined),
      ]);

    this.profile = profileResponse;
    this.profileItems = items ?? [];
    this.publishedRecipes = publishedRecipes?.recipes ?? [];
    this.isBlockedByMe = !!blockedUsers?.some(
      (blockedUser) => blockedUser.id === profileResponse.id,
    );

    this.applyFriendshipState(friends, profileResponse.id);
    this.applyRecipeShares(recipeShares, profileResponse.id);
  }

  isMyProfile(): boolean {
    return !!this.profile && this.me()?.id === this.profile.id;
  }

  async openImageViewer() {
    if (!this.profile) return;

    const imageViewerModal = await this.modalCtrl.create({
      component: ImageViewerComponent,
      cssClass: "imageViewerModal",
      componentProps: {
        imageUrls: this.profile.profileImages.map(
          (profileImage) => profileImage.image.location,
        ),
      },
    });
    imageViewerModal.present();
  }

  open(item: RouterOutputs["users"]["getVisibleUserProfileItems"][number]) {
    if (item.type === "all-recipes") {
      this.navCtrl.navigateForward(
        RouteMap.HomePage.getPath("main", { userId: item.userId }),
      );
    } else if (item.type === "label" && item.label) {
      this.navCtrl.navigateForward(
        RouteMap.HomePage.getPath("main", {
          userId: item.userId,
          selectedLabels: [item.label.title],
        }),
      );
    } else if (item.type === "recipe" && item.recipe) {
      this.navCtrl.navigateForward(RouteMap.RecipePage.getPath(item.recipe.id));
    }
  }

  openShared(recipeShare: RecipeShareSummary) {
    this.navCtrl.navigateForward(getRecipeSharePath(recipeShare));
  }

  openDiscoverRecipe(
    discoverRecipe: RouterOutputs["discover"]["getDiscoverRecipesByAuthor"]["recipes"][number],
  ) {
    this.navCtrl.navigateForward(
      RouteMap.DiscoverRecipePage.getPath(discoverRecipe.id),
    );
  }

  async addFriend() {
    const profile = this.profile;
    if (!profile) return;
    if (this.deletingFriend.busy()) return;

    const response = await this.addingFriend.run(() =>
      this.serverActionsService.users.createFriendship({
        friendId: profile.id,
      }),
    );

    if (!response) return;

    const message = await this.translate
      .get("pages.profile.inviteSent")
      .toPromise();
    const close = await this.translate.get("generic.close").toPromise();

    const tst = await this.toastCtrl.create({
      message,
      duration: 5000,
      buttons: [
        {
          side: "end",
          role: "cancel",
          text: close,
        },
      ],
    });
    tst.present();

    this.load();
  }

  async unfriend() {
    if (!this.profile) return;
    if (
      !(await this.removeFriendService.confirmRemoveFriend(this.profile.name))
    ) {
      return;
    }
    await this.deleteFriend();
  }

  async deleteFriend() {
    const profile = this.profile;
    if (!profile) return;
    if (this.addingFriend.busy()) return;

    const response = await this.deletingFriend.run(() =>
      this.serverActionsService.users.deleteFriendship({
        friendId: profile.id,
      }),
    );

    if (!response) return;

    const message = await this.translate
      .get("pages.profile.inviteRemoved")
      .toPromise();
    const close = await this.translate.get("generic.close").toPromise();

    const tst = await this.toastCtrl.create({
      message,
      duration: 5000,
      buttons: [
        {
          side: "end",
          role: "cancel",
          text: close,
        },
      ],
    });
    tst.present();

    this.load();
  }

  async presentPopover(event: Event) {
    if (!this.profile) return;

    const popover = await this.popoverCtrl.create({
      component: UserActionsPopoverPage,
      componentProps: {
        isBlockedByMe: this.isBlockedByMe,
        runAction: (action: UserActionsPopoverAction) =>
          this.runPopoverAction(action),
      },
      event,
    });
    await popover.present();

    const { data } = await popover.onWillDismiss<{
      action?: UserActionsPopoverAction;
    }>();
    if (!data || !data.action) return;

    switch (data.action) {
      case "report":
        return this.blockAndReportUserService.reportUser(this.profile);
      case "block":
        return this.block();
    }
  }

  private async runPopoverAction(action: UserActionsPopoverAction) {
    if (action === "unblock") await this.unblock();
  }

  async block() {
    if (!this.profile) return;

    const blocked = await this.blockAndReportUserService.blockUser(
      this.profile,
    );
    if (blocked) this.load();
  }

  async unblock() {
    const profile = this.profile;
    if (!profile) return;

    const unblocked = await this.unblocking.run(() =>
      this.blockAndReportUserService.unblockUser(profile),
    );
    if (unblocked) this.load();
  }

  async shareProfile() {
    if (!this.profile) return;

    const modal = await this.modalCtrl.create({
      component: ShareProfileModalPage,
      componentProps: {
        profile: this.profile,
      },
    });
    modal.present();
  }

  async sendMessage() {
    if (!this.profile) return;

    const modal = await this.modalCtrl.create({
      component: NewMessageModalPage,
      componentProps: {
        initialRecipientId: this.profile.id,
      },
    });
    modal.present();
  }

  isLoggedIn() {
    return this.utilService.isLoggedIn();
  }

  setupMyProfile() {
    this.navCtrl.navigateForward(RouteMap.MyProfilePage.getPath());
  }

  async setupMyProfileAlert() {
    const header = await this.translate
      .get("pages.profile.setup.header")
      .toPromise();
    const message = await this.translate
      .get("pages.profile.setup.message")
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const setup = await this.translate
      .get("pages.profile.setup.confirm")
      .toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: cancel,
        },
        {
          text: setup,
          handler: () => {
            this.setupMyProfile();
          },
        },
      ],
    });
    await alert.present();
    await alert.onDidDismiss();
  }

  async auth() {
    const authModal = await this.modalCtrl.create({
      component: AuthPage,
      componentProps: {
        register: true,
      },
    });
    await authModal.present();
    await authModal.onDidDismiss();
  }

  async authAndAddFriend() {
    await this.auth();
    if (!this.isLoggedIn()) return;

    await Promise.all([this.meQuery.refresh(), this.load()]);

    if (this.incomingFriendship || this.outgoingFriendship) {
      const message = await this.translate
        .get("pages.profile.alreadyRequested")
        .toPromise();

      const tst = await this.toastCtrl.create({
        message,
        duration: 3000,
      });
      await tst.present();
      return;
    }

    if (!this.me()?.enableProfile) {
      this.setupMyProfileAlert();
      return;
    }

    await this.addFriend();
  }
}
