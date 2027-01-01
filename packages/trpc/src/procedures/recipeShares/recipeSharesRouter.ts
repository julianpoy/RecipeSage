import { router } from "../../trpc";
import { deleteRecipeShares } from "./deleteRecipeShares";
import { getRecipeShares } from "./getRecipeShares";
import { upsertRecipeShares } from "./upsertRecipeShares";

export const recipeSharesRouter = router({
  deleteRecipeShares,
  getRecipeShares,
  upsertRecipeShares,
});
