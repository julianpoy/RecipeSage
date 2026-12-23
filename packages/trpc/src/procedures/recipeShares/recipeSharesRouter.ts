import { router } from "../../trpc";
import { deleteRecipeShare } from "./deleteRecipeShare";
import { getRecipeShares } from "./getRecipeShares";
import { saveRecipeShares } from "./saveRecipeShares";

export const recipeSharesRouter = router({
  deleteRecipeShare,
  getRecipeShares,
  saveRecipeShares,
});
