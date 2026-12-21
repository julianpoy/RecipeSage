import { PrismaTransactionClient } from "@recipesage/prisma";
import { generatePasswordHash } from "./generatePasswordHash";

export const setUserPassword = async (
  userId: string,
  password: string,
  tx: PrismaTransactionClient,
): Promise<void> => {
  const hashedPasswordInfo = await generatePasswordHash(password);

  await tx.user.update({
    where: {
      id: userId,
    },
    data: {
      passwordHash: hashedPasswordInfo.hash,
      passwordSalt: hashedPasswordInfo.salt,
      passwordVersion: hashedPasswordInfo.version,
    },
  });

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
