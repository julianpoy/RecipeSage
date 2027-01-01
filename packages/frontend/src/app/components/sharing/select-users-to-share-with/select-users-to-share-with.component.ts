import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  EventEmitter,
  Input,
  Output,
  inject,
  type OnDestroy,
  type OnInit,
} from "@angular/core";
import {
  IonAvatar,
  IonCheckbox,
  IonIcon,
  IonItem,
  IonItemGroup,
  IonLabel,
  IonList,
  IonListHeader,
  IonSpinner,
  IonText,
  ModalController,
  type CheckboxCustomEvent,
} from "@ionic/angular";
import type { UserPublic } from "@recipesage/prisma";
import { addIcons } from "ionicons";
import { personAddOutline } from "ionicons/icons";

import { AddFriendModalPage } from "../../../pages/social/add-friend-modal/add-friend-modal.page";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { ServerActionsService } from "../../../services/server-actions.service";
import { WebsocketService } from "../../../services/websocket.service";
import type { UserToShareWith } from "../../../utils/sharing/UserToShareWith";
import { LoadErrorComponent } from "../../load-error/load-error.component";

@Component({
  standalone: true,
  selector: "select-users-to-share-with",
  templateUrl: "select-users-to-share-with.component.html",
  styleUrls: ["select-users-to-share-with.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    LoadErrorComponent,
    IonAvatar,
    IonCheckbox,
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
export class SelectUsersToShareWithComponent implements OnInit, OnDestroy {
  private modalCtrl = inject(ModalController);
  private serverActionsService = inject(ServerActionsService);
  private websocketService = inject(WebsocketService);

  @Input() initialUserIds: string[] = [];
  @Input() getAccessTextKey?: (userId: string) => string | undefined;
  @Output() selectedUsersChange = new EventEmitter<UserToShareWith[]>();

  friendshipsQuery = this.serverActionsService.users.getMyFriendsAsSignal();
  usersToShareWith = computed(() => {
    const friendships = this.friendshipsQuery.value();
    if (!friendships) return undefined;

    const toUsersToShareWith = (
      users: UserPublic[],
      status: UserToShareWith["status"],
    ) =>
      users
        .map((user) => ({ user, status }))
        .sort((a, b) => a.user.name.localeCompare(b.user.name));

    return [
      ...toUsersToShareWith(friendships.friends, "friend"),
      ...toUsersToShareWith(friendships.incomingRequests, "requestReceived"),
      ...toUsersToShareWith(friendships.outgoingRequests, "requestSent"),
    ];
  });
  selectedUserIds = new Set<string>();

  constructor() {
    addIcons({ personAddOutline });

    effect(() => {
      if (this.usersToShareWith()) this.emitSelectedUsers();
    });
  }

  ngOnInit() {
    this.selectedUserIds = new Set(this.initialUserIds);
    this.websocketService.on("friendships:updated", this.refreshFriendships);
    this.websocketService.on("connected", this.refreshFriendships);
  }

  ngOnDestroy() {
    this.websocketService.off("friendships:updated", this.refreshFriendships);
    this.websocketService.off("connected", this.refreshFriendships);
  }

  private refreshFriendships = () => {
    this.friendshipsQuery.refresh();
  };

  isSelected({ user, status }: UserToShareWith) {
    return status !== "requestSent" && this.selectedUserIds.has(user.id);
  }

  private emitSelectedUsers() {
    this.selectedUsersChange.emit(
      this.usersToShareWith()?.filter((userToShareWith) =>
        this.isSelected(userToShareWith),
      ) ?? [],
    );
  }

  get friends() {
    return (
      this.usersToShareWith()?.filter(
        (userToShareWith) => userToShareWith.status === "friend",
      ) ?? []
    );
  }

  get areAllFriendsSelected() {
    return this.friends.every((userToShareWith) =>
      this.selectedUserIds.has(userToShareWith.user.id),
    );
  }

  toggleUser(userId: string, event: CheckboxCustomEvent) {
    this.setSelected([userId], event.detail.checked);
  }

  toggleAllFriends(event: CheckboxCustomEvent) {
    this.setSelected(
      this.friends.map((userToShareWith) => userToShareWith.user.id),
      event.detail.checked,
    );
  }

  private setSelected(userIds: string[], isSelected: boolean) {
    for (const userId of userIds) {
      if (isSelected) {
        this.selectedUserIds.add(userId);
      } else {
        this.selectedUserIds.delete(userId);
      }
    }
    this.emitSelectedUsers();
  }

  async addUser() {
    const modal = await this.modalCtrl.create({
      component: AddFriendModalPage,
    });
    await modal.present();

    const { data: addedUser } = await modal.onDidDismiss<UserPublic>();
    if (!addedUser) return;

    this.selectedUserIds.add(addedUser.id);
    await this.friendshipsQuery.refresh();
  }
}
