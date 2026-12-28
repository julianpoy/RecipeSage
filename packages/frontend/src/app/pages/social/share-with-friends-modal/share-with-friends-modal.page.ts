import {
  ChangeDetectionStrategy,
  Component,
  Input,
  inject,
  type OnInit,
} from "@angular/core";
import {
  AlertController,
  IonButton,
  IonButtons,
  IonCheckbox,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonItem,
  IonItemGroup,
  IonLabel,
  IonList,
  IonListHeader,
  IonRadio,
  IonRadioGroup,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ModalController,
  ToastController,
  type CheckboxCustomEvent,
  type RadioGroupCustomEvent,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import type { RecipeShareSummary } from "@recipesage/prisma";
import { addIcons } from "ionicons";
import {
  addOutline,
  calendarOutline,
  cartOutline,
  closeOutline,
  documentTextOutline,
  pricetagOutline,
  shareSocialOutline,
} from "ionicons/icons";

import {
  SelectRecipesAndLabelsModalComponent,
  type RecipesAndLabelsSelection,
} from "../../../components/select-recipes-and-labels-modal/select-recipes-and-labels-modal.component";
import { SelectCollaborationsModalComponent } from "../../../components/select-collaborations-modal/select-collaborations-modal.component";
import { SelectShareRecipientsComponent } from "../../../components/select-share-recipients/select-share-recipients.component";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { AcceptFriendRequestsService } from "../../../services/accept-friend-requests.service";
import { CollaborationsService } from "../../../services/collaborations.service";
import type { ErrorHandlers } from "../../../services/http-error-handler.service";
import { ServerActionsService } from "../../../services/server-actions.service";
import { ShareRecipientsService } from "../../../services/share-recipients.service";
import { UtilService } from "../../../services/util.service";
import type { CollaborationReference } from "../../../utils/CollaborationReference";
import type { RecipeShareTarget } from "../../../utils/RecipeShareTarget";
import type { ShareItem } from "../../../utils/ShareItem";
import type { ShareRecipientOption } from "../../../utils/ShareRecipientOption";
import type { ShareTarget } from "../../../utils/ShareTarget";
import { createBusyState } from "../../../utils/createBusyState";
import { formatNameList } from "../../../utils/formatNameList";
import { getRecipeShareTarget } from "../../../utils/getRecipeShareTarget";
import { getRecipeShareTargetInput } from "../../../utils/getRecipeShareTargetInput";

@Component({
  standalone: true,
  selector: "page-share-with-friends-modal",
  templateUrl: "share-with-friends-modal.page.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    SelectShareRecipientsComponent,
    IonButton,
    IonButtons,
    IonCheckbox,
    IonContent,
    IonFooter,
    IonHeader,
    IonIcon,
    IonItem,
    IonItemGroup,
    IonLabel,
    IonList,
    IonListHeader,
    IonRadio,
    IonRadioGroup,
    IonSpinner,
    IonTitle,
    IonToolbar,
  ],
})
export class ShareWithFriendsModalPage implements OnInit {
  private alertCtrl = inject(AlertController);
  private modalCtrl = inject(ModalController);
  private toastCtrl = inject(ToastController);
  private translate = inject(TranslateService);
  private utilService = inject(UtilService);
  private serverActionsService = inject(ServerActionsService);
  private collaborationsService = inject(CollaborationsService);
  private shareRecipientsService = inject(ShareRecipientsService);
  private acceptFriendRequestsService = inject(AcceptFriendRequestsService);

  @Input() initialRecipientUserIds: string[] = [];
  @Input() initialTargets: ShareTarget[] = [];

  iconByItemType: Record<ShareItem["type"], string> = {
    LABEL: "pricetag-outline",
    RECIPE: "document-text-outline",
    SHOPPING_LIST: "cart-outline",
    MEAL_PLAN: "calendar-outline",
  };

  isSharingAllRecipes = false;
  items: ShareItem[] = [];

  selectedPeople: ShareRecipientOption[] = [];
  private allRecipesAccessKeyByUserId: Record<string, string> = {};
  private itemAccessKeyByUserId: Record<string, string> = {};

  private modal?: HTMLIonModalElement;
  accessLevel: RecipeShareSummary["accessLevel"] = "VIEWER";
  sharing = createBusyState();
  private hasSharedSome = false;
  private ignoreErrors: ErrorHandlers = {
    "*": () => {},
  };

  constructor() {
    addIcons({
      addOutline,
      calendarOutline,
      cartOutline,
      closeOutline,
      documentTextOutline,
      pricetagOutline,
      shareSocialOutline,
    });
  }

  ngOnInit() {
    for (const target of this.initialTargets) {
      if (target.type === "ALL_RECIPES") {
        this.isSharingAllRecipes = true;
      } else {
        this.items.push(target);
      }
    }
    this.loadExistingAccess();
  }

  async ionViewDidEnter() {
    this.modal = await this.modalCtrl.getTop();
    if (!this.modal) return;

    this.modal.canDismiss = async (_data, role) => {
      if (role === "shared" || role === "closed") return true;
      this.close();
      return false;
    };
  }

  private async loadExistingAccess() {
    await Promise.all([this.loadAllRecipesAccess(), this.loadItemAccess()]);
  }

  private async loadAllRecipesAccess() {
    const response =
      await this.serverActionsService.recipeShares.getRecipeShares(
        { type: "ALL_RECIPES", direction: "sharedByMe" },
        this.ignoreErrors,
      );
    for (const { accessLevel, recipientUser } of response?.sharedByMe ?? []) {
      this.allRecipesAccessKeyByUserId[recipientUser.id] =
        accessLevel === "EDITOR"
          ? "pages.shareWithFriends.alreadyAll.canEdit"
          : "pages.shareWithFriends.alreadyAll.canView";
    }
  }

  private async loadItemAccess() {
    const target = this.onlyInitialTarget;
    if (!target) return;

    const recipients = await this.shareRecipientsService.getRecipients(
      target,
      this.ignoreErrors,
    );
    const isCollaboration =
      target.type === "SHOPPING_LIST" || target.type === "MEAL_PLAN";
    for (const { user, canEdit } of recipients ?? []) {
      if (isCollaboration) {
        this.itemAccessKeyByUserId[user.id] =
          "pages.shareWithFriends.alreadyShared";
        continue;
      }
      this.itemAccessKeyByUserId[user.id] = canEdit
        ? "pages.shareWithFriends.alreadyThis.canEdit"
        : "pages.shareWithFriends.alreadyThis.canView";
    }
  }

  private get onlyInitialTarget(): ShareItem | undefined {
    const target = this.initialTargets.at(0);
    return this.initialTargets.length > 1 || target?.type === "ALL_RECIPES"
      ? undefined
      : target;
  }

  get recipeItems() {
    return this.items.filter(
      (item) => item.type === "LABEL" || item.type === "RECIPE",
    );
  }

  get collaborationItems() {
    return this.items.filter(
      (item) => item.type === "SHOPPING_LIST" || item.type === "MEAL_PLAN",
    );
  }

  get chosenItems() {
    return this.isSharingAllRecipes ? this.collaborationItems : this.items;
  }

  get hasChosenRecipes() {
    return this.isSharingAllRecipes || this.recipeItems.length > 0;
  }

  getExistingAccessKey = (userId: string): string | undefined => {
    const allRecipesAccessKey = this.hasChosenRecipes
      ? this.allRecipesAccessKeyByUserId[userId]
      : undefined;
    return (
      allRecipesAccessKey ??
      (this.hasOnlyInitialItem ? this.itemAccessKeyByUserId[userId] : undefined)
    );
  };

  private get hasOnlyInitialItem() {
    return (
      !this.isSharingAllRecipes &&
      this.items.length === 1 &&
      this.items[0].id === this.onlyInitialTarget?.id
    );
  }

  get canShare() {
    return (
      this.selectedPeople.length > 0 &&
      (this.isSharingAllRecipes || this.items.length > 0)
    );
  }

  onAllRecipesChange(event: CheckboxCustomEvent) {
    this.isSharingAllRecipes = event.detail.checked;
  }

  onAccessLevelChange(
    event: RadioGroupCustomEvent<RecipeShareSummary["accessLevel"]>,
  ) {
    this.accessLevel = event.detail.value;
  }

  removeItem(item: ShareItem) {
    this.items = this.items.filter((existing) => existing !== item);
  }

  async chooseRecipesAndLabels() {
    const { recipeItems, collaborationItems } = this;
    const modal = await this.modalCtrl.create({
      component: SelectRecipesAndLabelsModalComponent,
      componentProps: {
        initialSelection: {
          labels: recipeItems.filter((item) => item.type === "LABEL"),
          recipes: recipeItems.filter((item) => item.type === "RECIPE"),
        },
      },
    });
    await modal.present();

    const { data } = await modal.onDidDismiss<RecipesAndLabelsSelection>();
    if (!data) return;

    this.items = [
      ...data.labels.map(({ id, title }): ShareItem => ({
        type: "LABEL",
        id,
        title,
      })),
      ...data.recipes.map(({ id, title }): ShareItem => ({
        type: "RECIPE",
        id,
        title,
      })),
      ...collaborationItems,
    ];
  }

  async chooseCollaborations() {
    const modal = await this.modalCtrl.create({
      component: SelectCollaborationsModalComponent,
      componentProps: {
        initialSelection: this.collaborationItems,
      },
    });
    await modal.present();

    const { data } = await modal.onDidDismiss<CollaborationReference[]>();
    if (!data) return;

    this.items = [...this.recipeItems, ...data];
  }

  async share() {
    if (!this.canShare) return;

    const { selectedPeople } = this;
    const message = await this.getSharedMessage(selectedPeople);
    const isShared = await this.sharing.run(() =>
      this.saveShares(selectedPeople),
    );
    if (!isShared) return;

    this.modal?.dismiss({ isShared: true }, "shared");
    const toast = await this.toastCtrl.create({
      message,
      duration: 5000,
    });
    toast.present();
  }

  private async saveShares(
    selectedPeople: ShareRecipientOption[],
  ): Promise<boolean> {
    const areRequestsAccepted =
      await this.acceptFriendRequestsService.acceptRequestsFrom(selectedPeople);
    if (!areRequestsAccepted) return false;

    const recipientUserIds = selectedPeople.map((person) => person.user.id);
    const recipeTargets: RecipeShareTarget[] = this.isSharingAllRecipes
      ? [{ type: "ALL_RECIPES" }]
      : this.recipeItems;
    const { collaborationItems } = this;

    if (
      recipeTargets.length &&
      !(await this.saveRecipeShares(recipientUserIds, recipeTargets))
    ) {
      return false;
    }

    const failedItems: ShareItem[] = [];
    for (const item of collaborationItems) {
      const updated = await this.collaborationsService.updateCollaborators(
        item,
        { addUserIds: recipientUserIds },
      );
      if (!updated) failedItems.push(item);
    }
    if (!failedItems.length) return true;

    this.hasSharedSome =
      recipeTargets.length > 0 ||
      failedItems.length < collaborationItems.length ||
      this.hasSharedSome;
    this.isSharingAllRecipes = false;
    this.items = failedItems;
    return false;
  }

  private async saveRecipeShares(
    recipientUserIds: string[],
    targets: RecipeShareTarget[],
  ): Promise<boolean> {
    const { recipeShares } = this.serverActionsService;
    const response = await recipeShares.getRecipeShares({});
    if (!response) return false;

    const isAlreadyEditor = (userId: string, target: RecipeShareTarget) =>
      response.sharedByMe.some((recipeShare) => {
        const existingTarget = getRecipeShareTarget(recipeShare);
        return (
          recipeShare.recipientUser.id === userId &&
          recipeShare.accessLevel === "EDITOR" &&
          existingTarget.type === target.type &&
          (existingTarget.type === "ALL_RECIPES" ||
            target.type === "ALL_RECIPES" ||
            existingTarget.id === target.id)
        );
      });
    const shares = recipientUserIds.flatMap((recipientUserId) =>
      targets
        .filter((target) => !isAlreadyEditor(recipientUserId, target))
        .map((target) => ({
          recipientUserId,
          target: getRecipeShareTargetInput(target),
          accessLevel: this.accessLevel,
        })),
    );
    if (!shares.length) return true;

    return !!(await recipeShares.upsertRecipeShares({ shares }));
  }

  private async getSharedMessage(
    selectedPeople: ShareRecipientOption[],
  ): Promise<string> {
    const formatNames = (people: ShareRecipientOption[]) =>
      formatNameList(
        people.map((person) => person.user.name),
        this.utilService.getCurrentLocale(),
      );
    const waitingPeople = this.hasChosenRecipes
      ? selectedPeople.filter((person) => person.status === "requestSent")
      : [];

    return waitingPeople.length
      ? await this.translate
          .get("pages.shareWithFriends.sharedWaiting", {
            names: formatNames(waitingPeople),
          })
          .toPromise()
      : await this.translate
          .get("pages.shareWithFriends.shared", {
            names: formatNames(selectedPeople),
          })
          .toPromise();
  }

  async close() {
    if (this.sharing.busy()) return;
    if (this.canShare && !(await this.confirmClose())) return;
    this.modal?.dismiss({ isShared: this.hasSharedSome }, "closed");
  }

  private async confirmClose() {
    const header = await this.translate
      .get("pages.shareWithFriends.discard.header")
      .toPromise();
    const message = await this.translate
      .get("pages.shareWithFriends.discard.message")
      .toPromise();
    const goBack = await this.translate
      .get("pages.shareWithFriends.discard.goBack")
      .toPromise();
    const close = await this.translate.get("generic.close").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: goBack,
          role: "cancel",
        },
        {
          text: close,
          role: "confirm",
        },
      ],
    });
    await alert.present();

    const { role } = await alert.onDidDismiss();
    return role === "confirm";
  }
}
