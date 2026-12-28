import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  Output,
  inject,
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
import type { ShareRecipientOption } from "../../../utils/sharing/ShareRecipientOption";
import { LoadErrorComponent } from "../../load-error/load-error.component";

@Component({
  standalone: true,
  selector: "select-share-recipients",
  templateUrl: "select-share-recipients.component.html",
  styleUrls: ["select-share-recipients.component.scss"],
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
export class SelectShareRecipientsComponent implements OnInit {
  private modalCtrl = inject(ModalController);
  private serverActionsService = inject(ServerActionsService);

  @Input() initialUserIds: string[] = [];
  @Input() getAccessTextKey?: (userId: string) => string | undefined;
  @Output() selectedPeopleChange = new EventEmitter<ShareRecipientOption[]>();

  loading = true;
  people?: ShareRecipientOption[];
  selectedUserIds = new Set<string>();

  constructor() {
    addIcons({ personAddOutline });
  }

  ngOnInit() {
    this.selectedUserIds = new Set(this.initialUserIds);
    this.loadPeople();
  }

  async loadPeople() {
    this.loading = true;
    const friendships = await this.serverActionsService.users.getMyFriends();
    this.loading = false;
    if (!friendships) return;

    const toPeople = (
      users: UserPublic[],
      status: ShareRecipientOption["status"],
    ) =>
      users
        .map((user) => ({ user, status }))
        .sort((a, b) => a.user.name.localeCompare(b.user.name));

    this.people = [
      ...toPeople(friendships.friends, "friend"),
      ...toPeople(friendships.incomingRequests, "requestReceived"),
      ...toPeople(friendships.outgoingRequests, "requestSent"),
    ];
    this.emitSelectedPeople();
  }

  private emitSelectedPeople() {
    this.selectedPeopleChange.emit(
      this.people?.filter(({ user }) => this.selectedUserIds.has(user.id)) ??
        [],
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

  togglePerson(userId: string, event: CheckboxCustomEvent) {
    this.setSelected([userId], event.detail.checked);
  }

  toggleAllFriends(event: CheckboxCustomEvent) {
    this.setSelected(
      this.friends.map((person) => person.user.id),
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
    this.emitSelectedPeople();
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
}
