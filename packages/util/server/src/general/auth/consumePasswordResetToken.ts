import { PrismaTransactionClient, User } from "@recipesage/prisma";
import { hashPasswordResetToken } from "./hashPasswordResetToken";

export const consumePasswordResetToken = async (
  token: string,
  tx: PrismaTransactionClient,
): Promise<User | undefined> => {
  const tokenHash = hashPasswordResetToken(token);

  const resetToken = await tx.passwordResetToken.findFirst({
    where: {
      tokenHash,
      expires: {
        gt: new Date(),
      },
    },
    select: {
      email: true,
      user: true,
    },
  });

  if (!resetToken || resetToken.email !== resetToken.user.email) {
    return undefined;
  }

  const { count } = await tx.passwordResetToken.deleteMany({
    where: {
      tokenHash,
    },
  });

  if (count === 0) return undefined;

  return resetToken.user;
};
