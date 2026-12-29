import type { RecipeShareSummary, UserPublic } from "@recipesage/prisma";

export interface UserWithAccess {
  user: UserPublic;
  canEdit: boolean;
  isFriendRequestAccepted: boolean;
  recipeShares: RecipeShareSummary[];
}
