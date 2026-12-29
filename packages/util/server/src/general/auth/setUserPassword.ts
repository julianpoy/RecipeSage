import { PrismaTransactionClient } from "@recipesage/prisma";
import { revokeUserSessions } from "./revokeUserSessions";
import { saveUserPasswordHash } from "./saveUserPasswordHash";

export const setUserPassword = async (
  userId: string,
  password: string,
  tx: PrismaTransactionClient,
): Promise<void> => {
  await saveUserPasswordHash(userId, password, tx);
  await revokeUserSessions(userId, tx);
};
