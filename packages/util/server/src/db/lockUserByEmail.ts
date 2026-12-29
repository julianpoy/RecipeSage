import { PrismaTransactionClient } from "@recipesage/prisma";

export const lockUserByEmail = async (
  email: string,
  tx: PrismaTransactionClient,
) => {
  await tx.$executeRaw`SELECT 1 FROM "Users" WHERE email = ${email} FOR UPDATE`;
};
