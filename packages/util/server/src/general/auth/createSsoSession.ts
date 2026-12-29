import { prisma, SessionDTO } from "@recipesage/prisma";
import { metrics } from "../metrics";
import { generatePasswordResetToken } from "./generatePasswordResetToken";
import { generateSession, SessionType } from "./generateSession";
import { revokeUserAppAccess } from "./revokeUserAppAccess";
import { revokeUserSessions } from "./revokeUserSessions";

export const createSsoSession = async (args: {
  email: string;
  name: string;
  allowRegistration: boolean;
  authType: "google" | "apple";
}): Promise<SessionDTO | undefined> => {
  const email = args.email.toLowerCase();

  const sessionDTO = await prisma.$transaction(async (tx) => {
    const existingUser = await tx.user.findUnique({
      where: {
        email,
      },
      select: {
        id: true,
      },
    });

    if (!existingUser && !args.allowRegistration) return undefined;

    const user = await tx.user.upsert({
      where: {
        email,
      },
      create: {
        name: args.name,
        email,
        emailVerifiedAt: new Date(),
      },
      update: {
        lastLogin: new Date(),
      },
    });

    let passwordConfirmationToken: string | undefined;
    if (!user.emailVerifiedAt && user.passwordHash) {
      passwordConfirmationToken = await generatePasswordResetToken(user, tx);
    } else if (!user.emailVerifiedAt) {
      await revokeUserSessions(user.id, tx);
      await revokeUserAppAccess(user.id, tx);
      await tx.user.update({
        where: {
          id: user.id,
        },
        data: {
          emailVerifiedAt: new Date(),
        },
      });
    }

    const session = await generateSession(user.id, SessionType.User, tx);

    return {
      token: session.token,
      userId: session.userId,
      email: user.email,
      isNewUser: !existingUser,
      passwordConfirmationToken,
    } satisfies SessionDTO;
  });

  if (!sessionDTO) return undefined;

  if (sessionDTO.isNewUser) {
    metrics.userCreated.inc({
      auth_type: args.authType,
    });
  } else {
    metrics.userLogin.inc({
      auth_type: args.authType,
    });
  }

  return sessionDTO;
};
