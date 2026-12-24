import { router } from "../../trpc";
import { deleteRecipeShares } from "./deleteRecipeShares";
import { getFriendSharingSummary } from "./getFriendSharingSummary";
import { getRecipeShareRecipients } from "./getRecipeShareRecipients";
import { getRecipeShares } from "./getRecipeShares";
import { getSharedLabels } from "./getSharedLabels";
import { saveRecipeShares } from "./saveRecipeShares";

export const recipeSharesRouter = router({
  deleteRecipeShares,
  getFriendSharingSummary,
  getRecipeShareRecipients,
  getRecipeShares,
  getSharedLabels,
  saveRecipeShares,
});
