import { PrismaTransactionClient } from "@recipesage/prisma";
import { removeLostRecipeAccess } from "./removeLostRecipeAccess";

export const removeRecipeSharesBetweenUsers = async (
  userIdA: string,
  userIdB: string,
  tx: PrismaTransactionClient,
) => {
  for (const [ownerUserId, recipientUserId] of [
    [userIdA, userIdB],
    [userIdB, userIdA],
  ]) {
    const { count } = await tx.recipeShare.deleteMany({
      where: {
        ownerUserId,
        recipientUserId,
      },
    });
    if (!count) continue;

    await removeLostRecipeAccess(
      {
        ownerUserId,
        recipientUserIds: [recipientUserId],
      },
      tx,
    );
  }
};
