import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  OnInit,
  Output,
  inject,
} from "@angular/core";
import {
  IonAvatar,
  IonButton,
  IonIcon,
  IonItem,
  IonItemGroup,
  IonLabel,
  IonList,
  IonSelect,
  IonSelectOption,
  IonSpinner,
  ModalController,
  NavController,
  ToastController,
  type SelectCustomEvent,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import { addIcons } from "ionicons";
import { peopleOutline } from "ionicons/icons";
import type { RecipeShareSummary, UserPublic } from "@recipesage/prisma";

import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";
import type { RouterInputs } from "../../services/server-actions/actions-base";
import { ServerActionsService } from "../../services/server-actions.service";
import { RouteMap } from "../../services/util.service";
import { createBusyState } from "../../utils/createBusyState";
import { LoadErrorComponent } from "../load-error/load-error.component";
import { NullStateComponent } from "../null-state/null-state.component";

type SaveRecipeSharesInput = RouterInputs["recipeShares"]["saveRecipeShares"];
type AccessLevel = SaveRecipeSharesInput["recipients"][number]["accessLevel"];

@Component({
  standalone: true,
  selector: "share-with-friends",
  templateUrl: "share-with-friends.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    LoadErrorComponent,
    NullStateComponent,
    IonAvatar,
    IonButton,
    IonIcon,
    IonItem,
    IonItemGroup,
    IonLabel,
    IonList,
    IonSelect,
    IonSelectOption,
    IonSpinner,
  ],
})
export class ShareWithFriendsComponent implements OnInit {
  private modalCtrl = inject(ModalController);
  private navCtrl = inject(NavController);
  private toastCtrl = inject(ToastController);
  private translate = inject(TranslateService);
  private serverActionsService = inject(ServerActionsService);

  @Input({
    required: true,
  })
  target!: SaveRecipeSharesInput["target"];
  @Input() recipeLabelIds: string[] = [];
  @Output() saved = new EventEmitter<void>();

  loading = true;
  saving = createBusyState();
  friends?: UserPublic[];
  accessLevelByUserId: Record<string, AccessLevel> = {};
  otherAccessByUserId: Record<string, { key: string; label?: string }> = {};
  private savedAccessLevelByUserId: Record<string, AccessLevel> = {};

  constructor() {
    addIcons({ peopleOutline });
  }

  ngOnInit() {
    this.load();
  }

  async load() {
    this.loading = true;
    const [friendships, recipeShares] = await Promise.all([
      this.serverActionsService.users.getMyFriends(),
      this.serverActionsService.recipeShares.getRecipeShares(),
    ]);
    this.loading = false;
    if (!friendships || !recipeShares) return;

    this.friends = friendships.friends.sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    for (const friend of this.friends) {
      const friendShares = recipeShares.sharedByMe.filter(
        (recipeShare) => recipeShare.recipientUser.id === friend.id,
      );
      const ownShare = friendShares.find((recipeShare) =>
        this.isForTarget(recipeShare),
      );
      const accessLevel = !ownShare
        ? "none"
        : ownShare.canEdit
          ? "editor"
          : "viewer";
      this.accessLevelByUserId[friend.id] = accessLevel;
      this.savedAccessLevelByUserId[friend.id] = accessLevel;

      const otherAccess = this.describeOtherAccess(friendShares);
      if (otherAccess) this.otherAccessByUserId[friend.id] = otherAccess;
    }
  }

  private isForTarget(recipeShare: RecipeShareSummary) {
    switch (this.target.type) {
      case "ALL_RECIPES":
        return recipeShare.type === "ALL_RECIPES";
      case "LABEL":
        return recipeShare.label?.id === this.target.labelId;
      case "RECIPE":
        return recipeShare.recipe?.id === this.target.recipeId;
    }
  }

  private describeOtherAccess(friendShares: RecipeShareSummary[]) {
    const broaderShares = friendShares
      .filter(
        (recipeShare) =>
          !this.isForTarget(recipeShare) &&
          (recipeShare.type === "ALL_RECIPES" ||
            (!!recipeShare.label &&
              this.recipeLabelIds.includes(recipeShare.label.id))),
      )
      .sort((a, b) => Number(b.canEdit) - Number(a.canEdit));
    const broadest = broaderShares.at(0);
    if (!broadest) return undefined;

    if (broadest.label) {
      return {
        key: broadest.canEdit
          ? "components.shareWithFriends.throughLabel.editor"
          : "components.shareWithFriends.throughLabel.viewer",
        label: broadest.label.title,
      };
    }
    return {
      key: broadest.canEdit
        ? "components.shareWithFriends.throughAllRecipes.editor"
        : "components.shareWithFriends.throughAllRecipes.viewer",
    };
  }

  get commonAccessLevel(): AccessLevel | undefined {
    const accessLevels = new Set(Object.values(this.accessLevelByUserId));
    return accessLevels.size === 1 ? [...accessLevels][0] : undefined;
  }

  get changedRecipients(): SaveRecipeSharesInput["recipients"] {
    return Object.entries(this.accessLevelByUserId)
      .filter(
        ([userId, accessLevel]) =>
          this.savedAccessLevelByUserId[userId] !== accessLevel,
      )
      .map(([userId, accessLevel]) => ({ userId, accessLevel }));
  }

  setAccessLevel(userId: string, event: SelectCustomEvent<AccessLevel>) {
    this.accessLevelByUserId[userId] = event.detail.value;
  }

  setAccessLevelForEveryone(event: SelectCustomEvent<AccessLevel>) {
    const accessLevel = event.detail.value;
    if (!accessLevel || accessLevel === this.commonAccessLevel) return;
    for (const friend of this.friends ?? []) {
      this.accessLevelByUserId[friend.id] = accessLevel;
    }
  }

  openPeople() {
    this.modalCtrl.dismiss();
    this.navCtrl.navigateForward(RouteMap.PeoplePage.getPath());
  }

  async save() {
    const recipients = this.changedRecipients;
    if (!recipients.length) return;

    const response = await this.saving.run(() =>
      this.serverActionsService.recipeShares.saveRecipeShares({
        target: this.target,
        recipients,
      }),
    );
    if (!response) return;

    this.savedAccessLevelByUserId = { ...this.accessLevelByUserId };

    const message = await this.translate
      .get("components.shareWithFriends.saved")
      .toPromise();
    const toast = await this.toastCtrl.create({
      message,
      duration: 3000,
    });
    toast.present();

    this.saved.emit();
  }
}
