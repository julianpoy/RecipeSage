import { broadcastWSEventIgnoringErrors, WSBroadcastEventType } from "../grip";

export const broadcastRecipeSharesUpdated = (
  recipeShares: {
    ownerUserId: string;
    recipientUserId: string;
  }[],
) => {
  const userIds = new Set(
    recipeShares.flatMap(({ ownerUserId, recipientUserId }) => [
      ownerUserId,
      recipientUserId,
    ]),
  );
  for (const userId of userIds) {
    broadcastWSEventIgnoringErrors(
      userId,
      WSBroadcastEventType.RecipeSharesUpdated,
      {},
    );
  }
};
