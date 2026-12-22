import { Component, Input, ChangeDetectionStrategy } from "@angular/core";
import { IonIcon, IonItem, IonLabel } from "@ionic/angular";
import { fitnessOutline } from "ionicons/icons";
import { addIcons } from "ionicons";
import type { RecipeSummary } from "@recipesage/prisma";
import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";

type RecipeNutrition = Pick<
  RecipeSummary,
  | "nutritionServingSize"
  | "nutritionCalories"
  | "nutritionTotalFat"
  | "nutritionSaturatedFat"
  | "nutritionTransFat"
  | "nutritionPolyunsaturatedFat"
  | "nutritionMonounsaturatedFat"
  | "nutritionCholesterol"
  | "nutritionSodium"
  | "nutritionTotalCarbs"
  | "nutritionDietaryFiber"
  | "nutritionTotalSugars"
  | "nutritionAddedSugars"
  | "nutritionProtein"
  | "nutritionVitaminD"
  | "nutritionCalcium"
  | "nutritionIron"
  | "nutritionPotassium"
  | "nutritionOtherDetails"
>;

@Component({
  standalone: true,
  selector: "recipe-nutrition",
  templateUrl: "recipe-nutrition.component.html",
  styleUrls: ["./recipe-nutrition.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [...SHARED_UI_IMPORTS, IonIcon, IonItem, IonLabel],
})
export class RecipeNutritionComponent {
  @Input({
    required: true,
  })
  recipe!: RecipeNutrition;

  constructor() {
    addIcons({ fitnessOutline });
  }

  hasNutrition(): boolean {
    return [
      this.recipe.nutritionServingSize,
      this.recipe.nutritionCalories,
      this.recipe.nutritionTotalFat,
      this.recipe.nutritionSaturatedFat,
      this.recipe.nutritionTransFat,
      this.recipe.nutritionPolyunsaturatedFat,
      this.recipe.nutritionMonounsaturatedFat,
      this.recipe.nutritionCholesterol,
      this.recipe.nutritionSodium,
      this.recipe.nutritionTotalCarbs,
      this.recipe.nutritionDietaryFiber,
      this.recipe.nutritionTotalSugars,
      this.recipe.nutritionAddedSugars,
      this.recipe.nutritionProtein,
      this.recipe.nutritionVitaminD,
      this.recipe.nutritionCalcium,
      this.recipe.nutritionIron,
      this.recipe.nutritionPotassium,
      this.recipe.nutritionOtherDetails,
    ].some((value) => value != null && value !== "");
  }
}
