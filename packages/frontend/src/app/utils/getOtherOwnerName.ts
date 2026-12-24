import type { RecipeSummaryLite } from "@recipesage/prisma";

export const getOtherOwnerName = (
  recipe: RecipeSummaryLite,
  myUserId: string | undefined,
): string | undefined =>
  !myUserId || recipe.userId === myUserId ? undefined : recipe.user.name;
