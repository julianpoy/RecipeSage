import { prisma, User } from "@recipesage/prisma";
import { TRPCError } from "@trpc/server";
import { lockUserByEmail } from "../db";
import { config } from "../general";

export const findOrCreateUserByVerifiedEmail = async (args: {
  verifiedEmail: string;
  name: string;
  allowRegistration: boolean;
}): Promise<{ user: User; isNewUser: boolean }> => {
  const email = args.verifiedEmail.toLowerCase();

  return prisma.$transaction(async (tx) => {
    let isNewUser = false;
    if (args.allowRegistration) {
      const { count } = await tx.user.createMany({
        data: [
          {
            name: args.name,
            email,
            emailVerifiedAt: new Date(),
          },
        ],
        skipDuplicates: true,
      });
      isNewUser = count > 0;
    }

    await lockUserByEmail(email, tx);
    const user = await tx.user.findUnique({
      where: {
        email,
      },
    });

    if (!user) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "An account with that email address was not found",
      });
    }

    if (isNewUser) return { user, isNewUser };

    if (
      user.passwordHash &&
      !user.emailVerifiedAt &&
      !config.passwordReset.useLegacyLinks
    ) {
      throw new TRPCError({
        code: "CONFLICT",
        message:
          "This account has a password, and the password must be reset before signing in with an SSO provider",
      });
    }

    const updatedUser = await tx.user.update({
      where: {
        id: user.id,
      },
      data: {
        lastLogin: new Date(),
        emailVerifiedAt:
          user.passwordHash || user.emailVerifiedAt ? undefined : new Date(),
      },
    });

    return { user: updatedUser, isNewUser };
  });
};
