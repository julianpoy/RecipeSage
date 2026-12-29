import { PrismaTransactionClient } from "@recipesage/prisma";

export const revokeUserAppAccess = async (
  userId: string,
  tx: PrismaTransactionClient,
): Promise<void> => {
  await tx.personalAccessToken.deleteMany({
    where: {
      userId,
    },
  });

  await tx.oAuthRecord.deleteMany({
    where: {
      userId,
    },
  });
};
