import { Component, inject, ChangeDetectionStrategy } from "@angular/core";
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonMenuButton,
  IonContent,
  IonIcon,
  IonRippleEffect,
  IonSpinner,
  NavController,
} from "@ionic/angular";
import { addIcons } from "ionicons";
import {
  restaurantOutline,
  downloadOutline,
  createOutline,
  arrowForwardOutline,
} from "ionicons/icons";

import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";
import { createBusyState } from "../../utils/createBusyState";
import { RouteMap } from "../../services/util.service";
import { ServerActionsService } from "../../services/server-actions.service";

@Component({
  standalone: true,
  selector: "page-welcome-flow",
  templateUrl: "welcome-flow.page.html",
  styleUrls: ["welcome-flow.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonMenuButton,
    IonContent,
    IonIcon,
    IonRippleEffect,
    IonSpinner,
  ],
})
export class WelcomeFlowPage {
  private navCtrl = inject(NavController);
  private serverActionsService = inject(ServerActionsService);

  creatingExampleRecipes = createBusyState();

  constructor() {
    addIcons({
      restaurantOutline,
      downloadOutline,
      createOutline,
      arrowForwardOutline,
    });
  }

  startBlank() {
    if (this.creatingExampleRecipes.busy()) return;
    this.navCtrl.navigateRoot(RouteMap.HomePage.getPath("main"));
  }

  async addExampleRecipes() {
    const response = await this.creatingExampleRecipes.run(() =>
      this.serverActionsService.recipes.createExampleRecipes(),
    );
    if (!response) return;

    this.navCtrl.navigateRoot(RouteMap.HomePage.getPath("main"));
  }

  goToImport() {
    if (this.creatingExampleRecipes.busy()) return;
    this.navCtrl.navigateRoot(RouteMap.ImportPage.getPath());
  }
}
