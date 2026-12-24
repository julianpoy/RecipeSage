import { PrismaTransactionClient } from "@recipesage/prisma";
import { deleteRecipeSharesAndUnlinkItems } from "./deleteRecipeSharesAndUnlinkItems";

export const deleteRecipeSharesBetweenUsers = async (
  userIdA: string,
  userIdB: string,
  tx: PrismaTransactionClient,
) => {
  await deleteRecipeSharesAndUnlinkItems(
    {
      OR: [
        {
          ownerUserId: userIdA,
          recipientUserId: userIdB,
        },
        {
          ownerUserId: userIdB,
          recipientUserId: userIdA,
        },
      ],
    },
    tx,
  );
};
