import { Component, inject, ChangeDetectionStrategy } from "@angular/core";
import { ActivatedRoute } from "@angular/router";
import { NavController } from "@ionic/angular";
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonBackButton,
  IonTitle,
  IonContent,
  IonList,
  IonItemGroup,
  IonItem,
  IonLabel,
  IonNote,
  IonBadge,
  IonIcon,
  IonSpinner,
} from "@ionic/angular";
import { alertCircleOutline, timeOutline } from "ionicons/icons";
import { addIcons } from "ionicons";
import type { RecipeVersionSection } from "@recipesage/prisma";

import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { RouteMap, UtilService } from "../../../services/util.service";
import { ServerActionsService } from "../../../services/server-actions.service";
import { NullStateComponent } from "../../../components/null-state/null-state.component";
import { LoadErrorComponent } from "../../../components/load-error/load-error.component";
import { CapabilitiesService } from "../../../services/capabilities.service";

const SECTION_LABEL_KEYS: Record<RecipeVersionSection, string> = {
  TITLE: "pages.editRecipe.input.title",
  DESCRIPTION: "pages.editRecipe.input.description",
  YIELD: "pages.recipeDetails.yield",
  ACTIVE_TIME: "pages.recipeDetails.activeTime",
  TOTAL_TIME: "pages.recipeDetails.totalTime",
  SOURCE: "pages.recipeDetails.source",
  URL: "pages.editRecipe.input.sourceUrl",
  INGREDIENTS: "pages.recipeDetails.ingredients",
  INSTRUCTIONS: "pages.recipeDetails.instructions",
  NOTES: "pages.recipeDetails.notes",
  NUTRITION: "pages.recipeVersions.section.nutrition",
  IMAGES: "pages.recipeVersions.section.images",
};

@Component({
  standalone: true,
  selector: "page-recipe-versions",
  templateUrl: "recipe-versions.page.html",
  styleUrls: ["recipe-versions.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    NullStateComponent,
    LoadErrorComponent,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonTitle,
    IonContent,
    IonList,
    IonItemGroup,
    IonItem,
    IonLabel,
    IonNote,
    IonBadge,
    IonIcon,
    IonSpinner,
  ],
})
export class RecipeVersionsPage {
  private navCtrl = inject(NavController);
  private route = inject(ActivatedRoute);
  private utilService = inject(UtilService);
  private serverActionsService = inject(ServerActionsService);
  capabilitiesService = inject(CapabilitiesService);

  sectionLabelKeys = SECTION_LABEL_KEYS;

  recipeId: string = (() => {
    const recipeId = this.route.snapshot.paramMap.get("recipeId");
    if (!recipeId) {
      this.navCtrl.navigateBack(RouteMap.HomePage.getPath("main"));
      throw new Error("No recipeId was provided");
    }
    return recipeId;
  })();
  defaultBackHref: string = RouteMap.RecipePage.getPath(this.recipeId);

  private versionsQuery =
    this.serverActionsService.recipes.getRecipeVersionsAsSignal(
      {
        recipeId: this.recipeId,
      },
      {
        403: () => {},
        404: () => {},
      },
    );
  versions = this.versionsQuery.value;
  me = this.serverActionsService.users.getMeAsSignal().value;
  status = this.versionsQuery.status;

  constructor() {
    addIcons({ alertCircleOutline, timeOutline });
  }

  ionViewWillEnter() {
    this.load();
  }

  load() {
    return this.versionsQuery.refresh();
  }

  formatDate(date: Date) {
    return date.toLocaleString(this.utilService.getCurrentLocale(), {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  openVersion(versionId: string) {
    this.navCtrl.navigateForward(
      RouteMap.RecipeVersionPage.getPath(this.recipeId, versionId),
    );
  }
}
