import {
  ChangeDetectionStrategy,
  Component,
  computed,
  Input,
  inject,
  type OnDestroy,
  type OnInit,
} from "@angular/core";
import {
  IonAvatar,
  IonIcon,
  IonItem,
  IonItemGroup,
  IonLabel,
  IonList,
  IonListHeader,
  IonSpinner,
  IonText,
  ModalController,
  NavController,
} from "@ionic/angular";
import type { RecipeSummary, UserPublic } from "@recipesage/prisma";
import { addIcons } from "ionicons";
import { earthOutline, personAddOutline } from "ionicons/icons";

import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import type { RefreshableSignal } from "../../../services/server-actions/actions-base";
import { ServerActionsService } from "../../../services/server-actions.service";
import { RouteMap } from "../../../services/util.service";
import { WebsocketService } from "../../../services/websocket.service";
import { SharingModalsService } from "../../../services/sharing/sharing-modals.service";
import { SharingService } from "../../../services/sharing/sharing.service";
import type { ShareableItem } from "../../../utils/sharing/ShareableItem";
import type { UserWithAccess } from "../../../utils/sharing/UserWithAccess";
import { isOnPublicProfile } from "../../../utils/sharing/isOnPublicProfile";
import { getProfilePath } from "../../../utils/getProfilePath";
import { LoadErrorComponent } from "../../load-error/load-error.component";

@Component({
  standalone: true,
  selector: "users-with-access",
  templateUrl: "users-with-access.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    LoadErrorComponent,
    IonAvatar,
    IonIcon,
    IonItem,
    IonItemGroup,
    IonLabel,
    IonList,
    IonListHeader,
    IonSpinner,
    IonText,
  ],
})
export class UsersWithAccessComponent implements OnInit, OnDestroy {
  private modalCtrl = inject(ModalController);
  private navCtrl = inject(NavController);
  private sharingModalsService = inject(SharingModalsService);
  private sharingService = inject(SharingService);
  private serverActionsService = inject(ServerActionsService);
  private websocketService = inject(WebsocketService);

  @Input({ required: true }) item!: ShareableItem;
  @Input() recipe?: RecipeSummary;

  usersWithAccessQuery!: RefreshableSignal<UserWithAccess[]>;
  private meQuery = this.serverActionsService.users.getMeAsSignal();
  private profileItemsQuery =
    this.serverActionsService.users.getMyPublicProfileItemsAsSignal({
      "*": () => {},
    });
  isOnPublicProfile = computed(() => {
    const { type, id } = this.item;
    if (type !== "RECIPE" && type !== "LABEL") return false;
    if (!this.meQuery.value()?.enableProfile) return false;

    return isOnPublicProfile(
      this.profileItemsQuery.value() ?? [],
      type === "RECIPE"
        ? {
            recipeId: id,
            labelIds: (this.recipe?.recipeLabels ?? []).map(
              ({ label }) => label.id,
            ),
          }
        : { labelIds: [id] },
    );
  });

  constructor() {
    addIcons({ earthOutline, personAddOutline });
  }

  ngOnInit() {
    this.usersWithAccessQuery = this.sharingService.getUsersWithAccessAsSignal(
      this.item,
    );
    this.websocketService.on("friendships:updated", this.refreshUsers);
    this.websocketService.on("recipeshares:updated", this.refreshUsers);
    this.websocketService.on("connected", this.refreshUsers);
  }

  ngOnDestroy() {
    this.websocketService.off("friendships:updated", this.refreshUsers);
    this.websocketService.off("recipeshares:updated", this.refreshUsers);
    this.websocketService.off("connected", this.refreshUsers);
  }

  private refreshUsers = () => {
    this.usersWithAccessQuery.refresh();
  };

  async change({ user, recipeShares }: UserWithAccess) {
    const { item } = this;
    const { shouldOpenProfile } =
      await this.sharingModalsService.openChangeUserAccess(
        item.type === "SHOPPING_LIST" || item.type === "MEAL_PLAN"
          ? { user, listOrPlan: item, canOpenProfile: true }
          : {
              user,
              recipeShares,
              openedFromItem: item,
              canOpenProfile: true,
            },
      );
    if (shouldOpenProfile) {
      await this.openProfile(user);
      return;
    }

    await this.usersWithAccessQuery.refresh();
  }

  async openMyProfile() {
    await this.modalCtrl.dismiss();
    this.navCtrl.navigateForward(RouteMap.MyProfilePage.getPath());
  }

  private async openProfile(user: UserPublic) {
    await this.modalCtrl.dismiss();
    this.navCtrl.navigateForward(getProfilePath(user));
  }

  async share() {
    const isShared = await this.sharingModalsService.openShareWithFriends({
      content: [this.item],
    });
    if (isShared) await this.usersWithAccessQuery.refresh();
  }
}
