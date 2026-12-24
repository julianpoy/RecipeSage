import { getRecipeShareVisibility } from "./getRecipeShareVisibility";
import type { RecipeConstraints } from "./recipeConstraints";
import { isRecipeVisibilityEmpty } from "./resolveRecipeVisibility";

export const getPersonalDataConstraints = async (args: {
  viewerUserId: string | undefined;
  requestedUserIds: string[] | undefined;
}): Promise<
  Pick<RecipeConstraints, "personalDataUserId" | "useOwnerLabels">
> => {
  const { viewerUserId, requestedUserIds } = args;

  if (!requestedUserIds) return { personalDataUserId: viewerUserId };
  if (!viewerUserId) return { useOwnerLabels: true };

  const sharedWithViewer = await getRecipeShareVisibility({
    recipientUserId: viewerUserId,
    ownerUserIds: requestedUserIds,
  });
  return {
    personalDataUserId: isRecipeVisibilityEmpty(sharedWithViewer)
      ? undefined
      : viewerUserId,
    useOwnerLabels: true,
  };
};
