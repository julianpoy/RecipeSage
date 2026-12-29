import { Component, inject, ChangeDetectionStrategy } from "@angular/core";
import { ActivatedRoute } from "@angular/router";
import {
  ToastController,
  AlertController,
  NavController,
  ModalController,
  PopoverController,
  type ToggleCustomEvent,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";

import { IS_SELFHOST } from "../../../../environments/environment";

import type { RecipeShareSummary } from "@recipesage/prisma";
import {
  MyRecipesIncludeFriendsOptions,
  MyRecipesPreferenceKey,
} from "@recipesage/util/shared";
import { PreferencesService } from "../../../services/preferences.service";
import { SharingAlertsService } from "../../../services/sharing/sharing-alerts.service";
import { SharingModalsService } from "../../../services/sharing/sharing-modals.service";
import { SharingService } from "../../../services/sharing/sharing.service";
import type { ShoppingListOrMealPlan } from "../../../utils/sharing/ShoppingListOrMealPlan";
import { getShoppingListOrMealPlanPath } from "../../../utils/sharing/getShoppingListOrMealPlanPath";
import { getRecipeSharePath } from "../../../utils/sharing/getRecipeSharePath";
import { ServerActionsService } from "../../../services/server-actions.service";
import { createBusyState } from "../../../utils/createBusyState";
import { createBusyStateById } from "../../../utils/createBusyStateById";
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
import { LoadErrorComponent } from "../../../components/load-error/load-error.component";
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
  IonItem,
  IonItemGroup,
  IonIcon,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonAvatar,
  IonFooter,
  IonButton,
  IonSpinner,
  IonText,
  IonToggle,
} from "@ionic/angular";
import {
  addOutline,
  bookmarksOutline,
  calendarOutline,
  cartOutline,
  compassOutline,
  documentTextOutline,
  ellipsisVertical,
  folderOutline,
  mailOutline,
  optionsOutline,
  pricetagOutline,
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
    LoadErrorComponent,
    NullStateComponent,
    SelfhostWarningItemComponent,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonMenuButton,
    IonBackButton,
    IonTitle,
    IonContent,
    IonItem,
    IonItemGroup,
    IonIcon,
    IonLabel,
    IonList,
    IonListHeader,
    IonNote,
    IonAvatar,
    IonFooter,
    IonButton,
    IonSpinner,
    IonText,
    IonToggle,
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
  private preferencesService = inject(PreferencesService);
  private sharingService = inject(SharingService);
  private sharingAlertsService = inject(SharingAlertsService);
  private sharingModalsService = inject(SharingModalsService);
  events = inject(EventService);

  defaultBackHref: string = RouteMap.PeoplePage.getPath();
  isSelfHost = IS_SELFHOST;
  enableDiscover =
    this.featureFlagService.flags[FeatureFlagKeys.EnableDiscover];

  private iconByShareType: Record<RecipeShareSummary["type"], string> = {
    ALL_RECIPES: "folder-outline",
    LABEL: "pricetag-outline",
    RECIPE: "document-text-outline",
  };
  private iconByShoppingListOrMealPlanType: Record<
    ShoppingListOrMealPlan["type"],
    string
  > = {
    SHOPPING_LIST: "cart-outline",
    MEAL_PLAN: "calendar-outline",
  };
  iconByProfileItemType: Record<
    RouterOutputs["users"]["getPublicUserProfileItems"][number]["type"],
    string
  > = {
    "all-recipes": "folder-outline",
    label: "pricetag-outline",
    recipe: "document-text-outline",
  };

  handleOrUserId = "";
  profile?: RouterOutputs["users"]["getUserProfileByHandle"];
  profileItems: RouterOutputs["users"]["getPublicUserProfileItems"] = [];
  hasLoadedShares = false;
  sharedByMe: RecipeShareSummary[] = [];
  sharedWithMe: RecipeShareSummary[] = [];
  listsAndPlansSharedByMe: ShoppingListOrMealPlan[] = [];
  listsAndPlansSharedWithMe: ShoppingListOrMealPlan[] = [];
  publishedRecipes: RouterOutputs["discover"]["getDiscoverRecipesByAuthor"]["recipes"] =
    [];
  incomingFriendship = false;
  outgoingFriendship = false;
  isBlockedByMe = false;
  addingFriend = createBusyState();
  deletingFriend = createBusyState();
  unblocking = createBusyState();
  updatingShare = createBusyStateById();

  private meQuery = this.serverActionsService.users.getMeAsSignal({
    401: () => {},
  });
  me = this.meQuery.value;

  constructor() {
    addIcons({
      addOutline,
      bookmarksOutline,
      calendarOutline,
      cartOutline,
      compassOutline,
      documentTextOutline,
      ellipsisVertical,
      folderOutline,
      mailOutline,
      optionsOutline,
      pricetagOutline,
    });
    this.applyRouteParams();
  }

  private applyRouteParams() {
    const handleOrUserId = this.route.snapshot.paramMap.get("handle");

    if (!handleOrUserId) {
      this.navCtrl.navigateRoot(RouteMap.PeoplePage.getPath());
      return;
    }

    this.handleOrUserId = handleOrUserId;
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
    if (!this.handleOrUserId) return;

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

    this.loadShoppingListsAndMealPlans();
    const [friends, blockedUsers, items, recipeShares] = await Promise.all([
      this.serverActionsService.users.getMyFriends(),
      this.serverActionsService.users.getMyBlockedUsers(),
      this.serverActionsService.users.getPublicUserProfileItems({
        userId: profileId,
      }),
      this.serverActionsService.recipeShares.getRecipeShares({
        userId: profileId,
      }),
    ]);

    if (friends) this.applyFriendshipState(friends, profileId);
    if (blockedUsers) {
      this.isBlockedByMe = blockedUsers.some(
        (blockedUser) => blockedUser.id === profileId,
      );
    }
    if (items) this.profileItems = items;
    if (recipeShares) this.applyRecipeShares(recipeShares);
  };

  loadShoppingListsAndMealPlans = async () => {
    const profileId = this.profile?.id;
    if (!profileId || !this.isLoggedIn()) return;

    const listsAndPlans = await this.fetchShoppingListsAndMealPlans();
    if (listsAndPlans)
      this.applyShoppingListsAndMealPlans(listsAndPlans, profileId);
  };

  private fetchShoppingListsAndMealPlans() {
    return this.sharingService.getShoppingListsAndMealPlans({
      "*": () => {},
    });
  }

  private applyShoppingListsAndMealPlans(
    listsAndPlans: ShoppingListOrMealPlan[],
    profileId: string,
  ) {
    this.listsAndPlansSharedByMe = listsAndPlans.filter(
      ({ isMine, collaboratorUsers }) =>
        isMine && collaboratorUsers.some((user) => user.id === profileId),
    );
    this.listsAndPlansSharedWithMe = listsAndPlans.filter(
      ({ isMine, ownerUser }) => !isMine && ownerUser.id === profileId,
    );
  }

  private applyRecipeShares(
    recipeShares: RouterOutputs["recipeShares"]["getRecipeShares"],
  ) {
    this.hasLoadedShares = true;
    this.sharedByMe = recipeShares.sharedByMe;
    this.sharedWithMe = recipeShares.sharedWithMe;
  }

  get isFriend() {
    return this.incomingFriendship && this.outgoingFriendship;
  }

  get sharesAllRecipesWithMe() {
    return this.sharedWithMe.some(
      (recipeShare) => recipeShare.type === "ALL_RECIPES",
    );
  }

  get isIncludingFriends() {
    return (
      this.preferencesService.preferences[
        MyRecipesPreferenceKey.IncludeFriends
      ] !== MyRecipesIncludeFriendsOptions.No
    );
  }

  onIncludeFriendsChange(event: ToggleCustomEvent) {
    if (event.detail.checked === this.isIncludingFriends) return;

    this.preferencesService.preferences[MyRecipesPreferenceKey.IncludeFriends] =
      event.detail.checked
        ? MyRecipesIncludeFriendsOptions.Yes
        : MyRecipesIncludeFriendsOptions.No;
    this.preferencesService.save();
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

  private async loadProfile() {
    if (this.handleOrUserId.startsWith("@")) {
      return this.serverActionsService.users.getUserProfileByHandle(
        { handle: this.handleOrUserId.substring(1) },
        {
          404: () => this.profileDisabledError(),
        },
      );
    }

    const profiles = await this.serverActionsService.users.getUserProfilesById(
      { ids: [this.handleOrUserId] },
      {
        400: () => this.profileDisabledError(),
      },
    );
    if (profiles && !profiles.length) this.profileDisabledError();
    return profiles?.at(0);
  }

  async load() {
    const profileResponse = await this.loadProfile();
    if (!profileResponse) return;

    const loggedIn = this.isLoggedIn();
    const [
      items,
      friends,
      blockedUsers,
      recipeShares,
      listsAndPlans,
      publishedRecipes,
    ] = await Promise.all([
      this.serverActionsService.users.getPublicUserProfileItems({
        userId: profileResponse.id,
      }),
      loggedIn
        ? this.serverActionsService.users.getMyFriends()
        : Promise.resolve(undefined),
      loggedIn
        ? this.serverActionsService.users.getMyBlockedUsers()
        : Promise.resolve(undefined),
      loggedIn
        ? this.serverActionsService.recipeShares.getRecipeShares({
            userId: profileResponse.id,
          })
        : Promise.resolve(undefined),
      loggedIn
        ? this.fetchShoppingListsAndMealPlans()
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
    if (recipeShares) this.applyRecipeShares(recipeShares);
    if (listsAndPlans) {
      this.applyShoppingListsAndMealPlans(listsAndPlans, profileResponse.id);
    }
  }

  isMyProfile(): boolean {
    return !!this.profile && this.me()?.id === this.profile.id;
  }

  async openImageViewer() {
    if (!this.profile?.profileImages.length) return;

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

  open(item: RouterOutputs["users"]["getPublicUserProfileItems"][number]) {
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

  openAllShared() {
    if (!this.profile) return;
    this.navCtrl.navigateForward(
      RouteMap.HomePage.getPath("main", { userId: this.profile.id }),
    );
  }

  async share() {
    if (!this.profile) return;

    const isShared = await this.sharingModalsService.openShareWithFriends({
      userIdsToShareWith: [this.profile.id],
    });
    if (isShared) this.loadFriendshipStateAndProfileItems();
  }

  getShareIcon(recipeShare: RecipeShareSummary) {
    return this.iconByShareType[recipeShare.type];
  }

  async changeShare(recipeShare: RecipeShareSummary) {
    await this.sharingModalsService.openChangeUserAccess({
      user: recipeShare.recipientUser,
      recipeShares: [recipeShare],
    });
    this.loadFriendshipStateAndProfileItems();
  }

  async presentSharedOptions(recipeShare: RecipeShareSummary) {
    const { id } = recipeShare;
    const option =
      await this.sharingAlertsService.presentReceivedRecipeShareOptions(
        recipeShare,
      );
    if (option === "open") this.openShared(recipeShare);
    if (option !== "leave") return;

    const response = await this.updatingShare.run(id, () =>
      this.serverActionsService.recipeShares.deleteRecipeShares({ ids: [id] }),
    );
    if (response) this.loadFriendshipStateAndProfileItems();
  }

  getShoppingListOrMealPlanIcon(listOrPlan: ShoppingListOrMealPlan) {
    return this.iconByShoppingListOrMealPlanType[listOrPlan.type];
  }

  openShoppingListOrMealPlan(listOrPlan: ShoppingListOrMealPlan) {
    this.navCtrl.navigateForward(getShoppingListOrMealPlanPath(listOrPlan));
  }

  async changeShoppingListOrMealPlanAccess(listOrPlan: ShoppingListOrMealPlan) {
    if (!this.profile) return;

    await this.sharingModalsService.openChangeUserAccess({
      user: this.profile,
      listOrPlan,
    });
    this.loadShoppingListsAndMealPlans();
  }

  async presentShoppingListOrMealPlanOptions(
    listOrPlan: ShoppingListOrMealPlan,
  ) {
    const option =
      await this.sharingAlertsService.presentReceivedShoppingListOrMealPlanOptions(
        listOrPlan,
      );
    if (option === "open") this.openShoppingListOrMealPlan(listOrPlan);
    if (option !== "leave") return;

    const response = await this.updatingShare.run(listOrPlan.id, () =>
      this.sharingService.leaveShoppingListOrMealPlan(listOrPlan),
    );
    if (response) this.loadShoppingListsAndMealPlans();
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
    const profile = this.profile;
    if (!profile) return;

    const [recipeShares, listsAndPlans] = await Promise.all([
      this.serverActionsService.recipeShares.getRecipeShares({
        userId: profile.id,
      }),
      this.sharingService.getShoppingListsAndMealPlans(),
    ]);
    if (!recipeShares || !listsAndPlans) return;

    this.applyRecipeShares(recipeShares);
    this.applyShoppingListsAndMealPlans(listsAndPlans, profile.id);
    const isConfirmed = await this.sharingAlertsService.confirmRemoveFriend(
      profile.name,
      {
        hasRecipes: this.sharedByMe.length > 0 || this.sharedWithMe.length > 0,
        hasListsOrPlans:
          this.listsAndPlansSharedByMe.length > 0 ||
          this.listsAndPlansSharedWithMe.length > 0,
      },
    );
    if (isConfirmed) await this.deleteFriend();
  }

  async cancelFriendRequest() {
    const profile = this.profile;
    if (!profile) return;

    const recipeShares =
      await this.serverActionsService.recipeShares.getRecipeShares({
        userId: profile.id,
      });
    if (!recipeShares) return;

    this.applyRecipeShares(recipeShares);
    if (
      this.sharedByMe.length &&
      !(await this.sharingAlertsService.confirmCancelRequest(profile.name))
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
        isFriend: this.isFriend,
        canShareProfile: this.profile.enableProfile,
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
      case "shareProfile":
        return this.shareProfile();
      case "removeFriend":
        return this.unfriend();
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

    await this.addFriend();
  }
}
