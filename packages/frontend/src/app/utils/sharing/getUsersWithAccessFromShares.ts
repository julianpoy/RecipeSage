import type { RecipeShareSummary } from "@recipesage/prisma";

import type { UserWithAccess } from "./UserWithAccess";

export const getUsersWithAccessFromShares = (
  recipeShares: RecipeShareSummary[],
): UserWithAccess[] => {
  const usersWithAccessById = new Map<string, UserWithAccess>();
  for (const recipeShare of recipeShares) {
    const { recipientUser, accessLevel } = recipeShare;
    const userWithAccess = usersWithAccessById.get(recipientUser.id) ?? {
      user: recipientUser,
      canEdit: false,
      recipeShares: [],
    };
    usersWithAccessById.set(recipientUser.id, {
      ...userWithAccess,
      canEdit: userWithAccess.canEdit || accessLevel === "EDITOR",
      recipeShares: [...userWithAccess.recipeShares, recipeShare],
    });
  }

  return [...usersWithAccessById.values()].sort((a, b) =>
    a.user.name.localeCompare(b.user.name),
  );
};
