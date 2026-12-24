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

import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";
import { ShareAccessService } from "../../services/share-access.service";
import {
  ShareRecipientsService,
  type ShareRecipient,
} from "../../services/share-recipients.service";
import { ShareWithFriendsService } from "../../services/share-with-friends.service";
import type { RecipeShareTarget } from "../../utils/RecipeShareTarget";
import type { ShareItem } from "../../utils/ShareItem";
import { getPersonPath } from "../../utils/getPersonPath";
import { LoadErrorComponent } from "../load-error/load-error.component";

@Component({
  standalone: true,
  selector: "share-recipients",
  templateUrl: "share-recipients.component.html",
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
export class ShareRecipientsComponent implements OnInit {
  private modalCtrl = inject(ModalController);
  private navCtrl = inject(NavController);
  private shareAccessService = inject(ShareAccessService);
  private shareRecipientsService = inject(ShareRecipientsService);
  private shareWithFriendsService = inject(ShareWithFriendsService);

  @Input({ required: true }) target!: ShareItem;

  loading = true;
  recipients?: ShareRecipient[];

  constructor() {
    addIcons({ personAddOutline });
  }

  ngOnInit() {
    this.load();
  }

  async load() {
    this.loading = true;
    this.recipients =
      (await this.shareRecipientsService.getRecipients(this.target)) ??
      this.recipients;
    this.loading = false;
  }

  async change({ user, shares }: ShareRecipient) {
    const { target } = this;
    const { shouldOpenPerson } = await this.shareAccessService.open(
      target.type === "SHOPPING_LIST" || target.type === "MEAL_PLAN"
        ? { user, collaboration: target, canOpenPerson: true }
        : {
            user,
            recipeShares: shares.map((share) => ({
              id: share.id,
              canEdit: share.canEdit,
              target: this.getShareTarget(share, target),
            })),
            viewedTarget: target,
            canOpenPerson: true,
          },
    );
    if (shouldOpenPerson) {
      await this.openPerson(user);
      return;
    }

    await this.load();
  }

  private getShareTarget(
    { type, label }: ShareRecipient["shares"][number],
    target: RecipeShareTarget,
  ): RecipeShareTarget {
    if (type === "ALL_RECIPES") return { type };
    return label ? { type: "LABEL", id: label.id, title: label.title } : target;
  }

  private async openPerson(user: UserPublic) {
    await this.modalCtrl.dismiss();
    this.navCtrl.navigateForward(getPersonPath(user));
  }

  async share() {
    const isShared = await this.shareWithFriendsService.open({
      targets: [this.target],
    });
    if (isShared) await this.load();
  }
}
