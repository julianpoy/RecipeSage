import {
  ChangeDetectionStrategy,
  Component,
  Input,
  inject,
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
import type { UserPublic } from "@recipesage/prisma";
import { addIcons } from "ionicons";
import { personAddOutline } from "ionicons/icons";

import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { SharingModalsService } from "../../../services/sharing/sharing-modals.service";
import { SharingService } from "../../../services/sharing/sharing.service";
import type { ShareableItem } from "../../../utils/sharing/ShareableItem";
import type { UserWithAccess } from "../../../utils/sharing/UserWithAccess";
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
export class UsersWithAccessComponent implements OnInit {
  private modalCtrl = inject(ModalController);
  private navCtrl = inject(NavController);
  private sharingModalsService = inject(SharingModalsService);
  private sharingService = inject(SharingService);

  @Input({ required: true }) item!: ShareableItem;

  loading = true;
  usersWithAccess?: UserWithAccess[];

  constructor() {
    addIcons({ personAddOutline });
  }

  ngOnInit() {
    this.load();
  }

  async load() {
    this.loading = true;
    this.usersWithAccess =
      (await this.sharingService.getUsersWithAccess(this.item)) ??
      this.usersWithAccess;
    this.loading = false;
  }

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

    await this.load();
  }

  private async openProfile(user: UserPublic) {
    await this.modalCtrl.dismiss();
    this.navCtrl.navigateForward(getProfilePath(user));
  }

  async share() {
    const isShared = await this.sharingModalsService.openShareWithFriends({
      content: [this.item],
    });
    if (isShared) await this.load();
  }
}
