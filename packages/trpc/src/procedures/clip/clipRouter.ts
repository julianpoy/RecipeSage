import { router } from "../../trpc";
import { getRecipeFromUrl } from "./getRecipeFromUrl";

export const clipRouter = router({
  getRecipeFromUrl,
});
