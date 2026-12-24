import { PrismaTransactionClient } from "@recipesage/prisma";

export const lockUsers = async (
  userIds: string[],
  tx: PrismaTransactionClient,
) => {
  if (!userIds.length) return;

  await tx.$executeRaw`SELECT 1 FROM "Users" WHERE id = ANY(${userIds}::uuid[]) ORDER BY id FOR NO KEY UPDATE`;
};
