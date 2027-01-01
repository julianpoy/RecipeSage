import {
  Component,
  computed,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import { ActivatedRoute } from "@angular/router";
import {
  AlertController,
  ModalController,
  NavController,
  ToastController,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonBackButton,
  IonTitle,
  IonContent,
  IonItem,
  IonThumbnail,
  IonLabel,
  IonGrid,
  IonRow,
  IonCol,
  IonButton,
  IonIcon,
  IonSpinner,
} from "@ionic/angular";
import {
  alertCircleOutline,
  bookOutline,
  documentTextOutline,
  listOutline,
  timeOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";
import {
  inferRecipeNotation,
  parseIngredients,
  parseInstructions,
  parseNotes,
} from "@recipesage/util/shared";

import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { RouteMap, UtilService } from "../../../services/util.service";
import { ServerActionsService } from "../../../services/server-actions.service";
import { ImageViewerComponent } from "../../../modals/image-viewer/image-viewer.component";
import { InfoBlockComponent } from "../../../components/info-block/info-block.component";
import { IngredientsInstructionsLayoutComponent } from "../../../components/ingredients-instructions-layout/ingredients-instructions-layout.component";
import { LoadErrorComponent } from "../../../components/load-error/load-error.component";
import { NullStateComponent } from "../../../components/null-state/null-state.component";
import { RecipeNutritionComponent } from "../../../components/recipe-nutrition/recipe-nutrition.component";
import { createBusyState } from "../../../utils/createBusyState";
import { linkifyHtml } from "../../../utils/linkify";
import { resolveStorageLocation } from "../../../utils/resolveStorageLocation";

@Component({
  standalone: true,
  selector: "page-recipe-version",
  templateUrl: "recipe-version.page.html",
  styleUrls: ["recipe-version.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    InfoBlockComponent,
    IngredientsInstructionsLayoutComponent,
    LoadErrorComponent,
    NullStateComponent,
    RecipeNutritionComponent,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonTitle,
    IonContent,
    IonItem,
    IonThumbnail,
    IonLabel,
    IonGrid,
    IonRow,
    IonCol,
    IonButton,
    IonIcon,
    IonSpinner,
  ],
})
export class RecipeVersionPage {
  private navCtrl = inject(NavController);
  private alertCtrl = inject(AlertController);
  private modalCtrl = inject(ModalController);
  private toastCtrl = inject(ToastController);
  private route = inject(ActivatedRoute);
  private translate = inject(TranslateService);
  private utilService = inject(UtilService);
  private serverActionsService = inject(ServerActionsService);

  recipeId = this.getRequiredParam("recipeId");
  versionId = this.getRequiredParam("versionId");
  defaultBackHref: string = RouteMap.RecipeVersionsPage.getPath(this.recipeId);

  private versionQuery =
    this.serverActionsService.recipes.getRecipeVersionAsSignal(
      {
        id: this.versionId,
      },
      {
        403: () => {},
        404: () => {},
      },
    );
  version = this.versionQuery.value;
  status = this.versionQuery.status;
  restoring = createBusyState();

  parsedContent = computed(() => {
    const version = this.version();
    if (!version) return undefined;

    const decimalNotationMode = inferRecipeNotation(
      version,
      this.utilService.getCurrentLocale(),
    );
    const images = version.recipeVersionImages.map((versionImage) => ({
      url: resolveStorageLocation(versionImage.image.location),
    }));

    return {
      ingredients: parseIngredients(version.ingredients, "1", {
        decimalNotationMode,
      }),
      instructions: parseInstructions(version.instructions, "1", {
        decimalNotationMode,
        images,
      }),
      notes: version.notes
        ? parseNotes(version.notes, "1", { decimalNotationMode, images }).map(
            (note) => ({
              ...note,
              htmlContent: linkifyHtml(note.htmlContent),
            }),
          )
        : [],
    };
  });

  constructor() {
    addIcons({
      alertCircleOutline,
      bookOutline,
      documentTextOutline,
      listOutline,
      timeOutline,
    });
  }

  private getRequiredParam(name: string) {
    const param = this.route.snapshot.paramMap.get(name);
    if (!param) {
      this.navCtrl.navigateBack(RouteMap.HomePage.getPath("main"));
      throw new Error(`No ${name} was provided`);
    }
    return param;
  }

  load() {
    return this.versionQuery.refresh();
  }

  formatDate(date: Date) {
    return date.toLocaleString(this.utilService.getCurrentLocale(), {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  async openImageViewer() {
    const version = this.version();
    if (!version) return;

    const imageViewerModal = await this.modalCtrl.create({
      component: ImageViewerComponent,
      cssClass: "imageViewerModal",
      componentProps: {
        imageUrls: version.recipeVersionImages.map(
          (versionImage) => versionImage.image.location,
        ),
      },
    });
    imageViewerModal.present();
  }

  async restore() {
    const header = await this.translate
      .get("pages.recipeVersion.restore.header")
      .toPromise();
    const message = await this.translate
      .get("pages.recipeVersion.restore.message")
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const confirm = await this.translate
      .get("pages.recipeVersion.restore.confirm")
      .toPromise();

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
          role: "confirm",
        },
      ],
    });
    await alert.present();

    const { role } = await alert.onDidDismiss();
    if (role !== "confirm") return;

    await this._restore();
  }

  private async _restore() {
    const response = await this.restoring.run(() =>
      this.serverActionsService.recipes.restoreRecipeVersion({
        id: this.versionId,
      }),
    );
    if (!response) return;

    this.navCtrl.navigateBack(RouteMap.RecipePage.getPath(response.id));

    const message = await this.translate
      .get("pages.recipeVersion.restored")
      .toPromise();
    const toast = await this.toastCtrl.create({
      message,
      duration: 3000,
    });
    toast.present();
  }
}
