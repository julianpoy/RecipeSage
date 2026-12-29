import { prisma, PrismaTransactionClient, User } from "@recipesage/prisma";
import { randomBytes } from "node:crypto";
import { hashPasswordResetToken } from "./hashPasswordResetToken";

const PASSWORD_RESET_TOKEN_VALIDITY_LENGTH_HOURS = 1;

export const generatePasswordResetToken = async (
  user: Pick<User, "id" | "email">,
  tx: PrismaTransactionClient = prisma,
): Promise<string> => {
  const now = new Date();

  await tx.passwordResetToken.deleteMany({
    where: {
      userId: user.id,
      expires: {
        lt: now,
      },
    },
  });

  const expires = new Date(now);
  expires.setHours(
    expires.getHours() + PASSWORD_RESET_TOKEN_VALIDITY_LENGTH_HOURS,
  );

  const token = randomBytes(48).toString("hex");

  await tx.passwordResetToken.create({
    data: {
      userId: user.id,
      email: user.email,
      tokenHash: hashPasswordResetToken(token),
      expires,
    },
  });

  return token;
};
