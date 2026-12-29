import { PrismaTransactionClient } from "@recipesage/prisma";
import { generatePasswordHash } from "./generatePasswordHash";

export const saveUserPasswordHash = async (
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
};
