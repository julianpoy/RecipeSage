import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import {
  AlertController,
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonItemGroup,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ModalController,
  NavController,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import { addIcons } from "ionicons";
import {
  addOutline,
  documentTextOutline,
  folderOutline,
  pricetagOutline,
} from "ionicons/icons";
import type { RecipeShareSummary } from "@recipesage/prisma";

import { LoadErrorComponent } from "../../../components/load-error/load-error.component";
import { NullStateComponent } from "../../../components/null-state/null-state.component";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import type {
  RouterInputs,
  RouterOutputs,
} from "../../../services/server-actions/actions-base";
import { ServerActionsService } from "../../../services/server-actions.service";
import { RouteMap, UtilService } from "../../../services/util.service";
import { WebsocketService } from "../../../services/websocket.service";
import { createBusyStateById } from "../../../utils/createBusyStateById";
import { getRecipeSharePath } from "../../../utils/getRecipeSharePath";
import { ShareWithFriendsModalPage } from "../share-with-friends-modal/share-with-friends-modal.page";

type SharedByMeItem = {
  key: string;
  type: RecipeShareSummary["type"];
  target: RouterInputs["recipeShares"]["saveRecipeShares"]["target"];
  title: string;
  editorNames: string;
  viewerNames: string;
};

@Component({
  standalone: true,
  selector: "page-sharing",
  templateUrl: "sharing.page.html",
  styleUrls: ["sharing.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    LoadErrorComponent,
    NullStateComponent,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonItemGroup,
    IonLabel,
    IonList,
    IonListHeader,
    IonNote,
    IonSpinner,
    IonTitle,
    IonToolbar,
  ],
})
export class SharingPage {
  private navCtrl = inject(NavController);
  private modalCtrl = inject(ModalController);
  private alertCtrl = inject(AlertController);
  private translate = inject(TranslateService);
  private utilService = inject(UtilService);
  private serverActionsService = inject(ServerActionsService);
  private websocketService = inject(WebsocketService);

  defaultBackHref: string = RouteMap.PeoplePage.getPath();
  iconByType: Record<RecipeShareSummary["type"], string> = {
    ALL_RECIPES: "folder-outline",
    LABEL: "pricetag-outline",
    RECIPE: "document-text-outline",
  };

  loading = true;
  recipeShares?: RouterOutputs["recipeShares"]["getRecipeShares"];
  sharedByMe: SharedByMeItem[] = [];
  leaving = createBusyStateById();

  constructor() {
    addIcons({
      addOutline,
      documentTextOutline,
      folderOutline,
      pricetagOutline,
    });
  }

  ionViewWillEnter() {
    this.load();
    this.websocketService.on("recipeshares:updated", this.load);
    this.websocketService.on("friendships:updated", this.load);
  }

  ionViewWillLeave() {
    this.websocketService.off("recipeshares:updated", this.load);
    this.websocketService.off("friendships:updated", this.load);
  }

  load = async () => {
    this.loading = true;
    const recipeShares =
      await this.serverActionsService.recipeShares.getRecipeShares();
    this.loading = false;
    if (!recipeShares) return;

    this.recipeShares = recipeShares;
    this.sharedByMe = this.groupByTarget(recipeShares.sharedByMe);
  };

  get isSharingAllRecipes() {
    return this.sharedByMe.some((item) => item.type === "ALL_RECIPES");
  }

  private groupByTarget(recipeShares: RecipeShareSummary[]): SharedByMeItem[] {
    const sharesByKey = new Map<string, RecipeShareSummary[]>();
    for (const recipeShare of recipeShares) {
      const key =
        recipeShare.label?.id ?? recipeShare.recipe?.id ?? recipeShare.type;
      sharesByKey.set(key, [...(sharesByKey.get(key) ?? []), recipeShare]);
    }

    const listFormat = new Intl.ListFormat(
      this.utilService.getCurrentLocale(),
      { type: "conjunction" },
    );
    const formatNames = (shares: RecipeShareSummary[]) =>
      listFormat.format(
        shares.map((recipeShare) => recipeShare.recipientUser.name),
      );

    return [...sharesByKey].map(([key, shares]) => {
      const { type, label, recipe } = shares[0];
      return {
        key,
        type,
        target: label
          ? { type: "LABEL", labelId: label.id }
          : recipe
            ? { type: "RECIPE", recipeId: recipe.id }
            : { type: "ALL_RECIPES" },
        title: label?.title ?? recipe?.title ?? "",
        editorNames: formatNames(shares.filter((share) => share.canEdit)),
        viewerNames: formatNames(shares.filter((share) => !share.canEdit)),
      };
    });
  }

  shareAllRecipes() {
    return this.presentShareModal({ type: "ALL_RECIPES" }, "");
  }

  manage(item: SharedByMeItem) {
    return this.presentShareModal(item.target, item.title);
  }

  private async presentShareModal(
    target: SharedByMeItem["target"],
    title: string,
  ) {
    const modal = await this.modalCtrl.create({
      component: ShareWithFriendsModalPage,
      componentProps: { target, title },
    });
    await modal.present();
    await modal.onDidDismiss();
    this.load();
  }

  open(recipeShare: RecipeShareSummary) {
    this.navCtrl.navigateForward(getRecipeSharePath(recipeShare));
  }

  async leave(recipeShare: RecipeShareSummary) {
    const header = await this.translate
      .get("pages.sharing.leave.header")
      .toPromise();
    const message = await this.translate
      .get("pages.sharing.leave.message", { name: recipeShare.ownerUser.name })
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const confirm = await this.translate.get("pages.sharing.leave").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: cancel,
          role: "cancel",
        },
        {
          text: confirm,
          role: "destructive",
          cssClass: "alertDanger",
        },
      ],
    });
    await alert.present();

    const { role } = await alert.onDidDismiss();
    if (role !== "destructive") return;

    await this.leaving.run(recipeShare.id, () =>
      this.serverActionsService.recipeShares.deleteRecipeShare({
        id: recipeShare.id,
      }),
    );
    this.load();
  }
}
