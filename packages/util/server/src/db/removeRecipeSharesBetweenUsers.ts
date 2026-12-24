import { PrismaTransactionClient } from "@recipesage/prisma";
import { deleteRecipeSharesAndLostAccess } from "./deleteRecipeSharesAndLostAccess";

export const removeRecipeSharesBetweenUsers = async (
  userIdA: string,
  userIdB: string,
  tx: PrismaTransactionClient,
) => {
  await deleteRecipeSharesAndLostAccess(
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
