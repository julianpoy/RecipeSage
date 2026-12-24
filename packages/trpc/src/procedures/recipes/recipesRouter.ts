import { router } from "../../trpc";
import { createRecipe } from "./createRecipe";
import { createExampleRecipes } from "./createExampleRecipes";
import { deleteAllRecipes } from "./deleteAllRecipes";
import { deleteRecipe } from "./deleteRecipe";
import { deleteRecipesByIds } from "./deleteRecipesByIds";
import { deleteRecipesByLabelIds } from "./deleteRecipesByLabelIds";
import { getSyncRecipesManifestV1 } from "./getSyncRecipesManifestV1";
import { getRecipe } from "./getRecipe";
import { getRecipeCount } from "./getRecipeCount";
import { getRecipeVersion } from "./getRecipeVersion";
import { getRecipeVersions } from "./getRecipeVersions";
import { getRecipes } from "./getRecipes";
import { getRecipesV2 } from "./getRecipesV2";
import { getRecipesByIds } from "./getRecipesByIds";
import { getRecipesByTitle } from "./getRecipesByTitle";
import { getRecipesByUrl } from "./getRecipesByUrl";
import { getSimilarRecipes } from "./getSimilarRecipes";
import { getUniqueRecipeTitle } from "./getUniqueRecipeTitle";
import { restoreRecipeVersion } from "./restoreRecipeVersion";
import { searchRecipes } from "./searchRecipes";
import { searchRecipesV2 } from "./searchRecipesV2";
import { searchRecipesByIngredients } from "./searchRecipesByIngredients";
import { updateRecipe } from "./updateRecipe";
import { updateRecipeV2 } from "./updateRecipeV2";

export const recipesRouter = router({
  createRecipe,
  createExampleRecipes,
  getRecipe,
  getRecipeCount,
  updateRecipe,
  updateRecipeV2,
  deleteRecipe,
  deleteRecipesByIds,
  deleteRecipesByLabelIds,
  deleteAllRecipes,
  getRecipes,
  getRecipesV2,
  getRecipesByIds,
  getSyncRecipesManifestV1,
  searchRecipes,
  searchRecipesV2,
  searchRecipesByIngredients,
  getSimilarRecipes,
  getRecipesByTitle,
  getRecipesByUrl,
  getUniqueRecipeTitle,
  getRecipeVersions,
  getRecipeVersion,
  restoreRecipeVersion,
});
