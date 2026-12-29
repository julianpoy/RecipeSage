import { PrismaTransactionClient } from "@recipesage/prisma";

export const revokeUserSessions = async (
  userId: string,
  tx: PrismaTransactionClient,
): Promise<void> => {
  await tx.fCMToken.deleteMany({
    where: {
      userId,
    },
  });

  await tx.session.deleteMany({
    where: {
      userId,
    },
  });

  await tx.passwordResetToken.deleteMany({
    where: {
      userId,
    },
  });
};
