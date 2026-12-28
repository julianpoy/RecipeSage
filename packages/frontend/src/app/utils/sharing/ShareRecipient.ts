import type { RecipeShareSummary, UserPublic } from "@recipesage/prisma";

export interface ShareRecipient {
  user: UserPublic;
  canEdit: boolean;
  isFriendRequestAccepted: boolean;
  recipeShares: RecipeShareSummary[];
}
