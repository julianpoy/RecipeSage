import type { ProfileItemSummary } from "@recipesage/prisma";

export const isOnPublicProfile = (
  profileItems: ProfileItemSummary[],
  { recipeId, labelIds }: { recipeId?: string; labelIds: string[] },
) =>
  profileItems.some(({ type, recipe, label }) => {
    switch (type) {
      case "all-recipes":
        return true;
      case "label":
        return !!label && labelIds.includes(label.id);
      case "recipe":
        return !!recipe && recipe.id === recipeId;
    }
  });
