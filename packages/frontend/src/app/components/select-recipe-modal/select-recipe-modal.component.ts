import { Component, inject, ChangeDetectionStrategy } from "@angular/core";
import {
  ModalController,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonIcon,
  IonContent,
} from "@ionic/angular";
import type { RecipeSummary } from "@recipesage/prisma";
import { closeOutline } from "ionicons/icons";
import { addIcons } from "ionicons";

import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";
import { PreferencesService } from "../../services/preferences.service";
import { SelectRecipeComponent } from "../select-recipe/select-recipe.component";

@Component({
  standalone: true,
  selector: "select-recipe-modal",
  templateUrl: "select-recipe-modal.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    SelectRecipeComponent,
  ],
})
export class SelectRecipeModalComponent {
  private modalCtrl = inject(ModalController);
  private preferencesService = inject(PreferencesService);

  includeAllFriends =
    this.preferencesService.includesFriendsRecipesWhenSearching;

  constructor() {
    addIcons({ closeOutline });
  }

  onSelect(recipe: RecipeSummary) {
    this.modalCtrl.dismiss(recipe);
  }

  cancel() {
    this.modalCtrl.dismiss();
  }
}
