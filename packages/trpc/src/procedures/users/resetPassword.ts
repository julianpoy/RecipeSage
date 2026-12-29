import { prisma, SessionDTO, sessionDTOSchema } from "@recipesage/prisma";
import { publicProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import * as Sentry from "@sentry/node";
import {
  SessionType,
  consumePasswordResetToken,
  generateSession,
  metrics,
  revokeUserAppAccess,
  sendPasswordChangedEmail,
  setUserPassword,
} from "@recipesage/util/server/general";

const createInvalidTokenError = () =>
  new TRPCError({
    code: "FORBIDDEN",
    message: "This password reset link is invalid or has expired",
  });

export const resetPassword = publicProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/users/resetPassword",
      tags: ["users"],
      summary:
        "Set a new password with a password-reset token and receive a session token",
      protect: false,
    },
  })
  .input(
    z.object({
      token: z.string(),
      password: z.string().min(6).max(1000),
      disconnectApps: z.boolean().default(false),
    }),
  )
  .output(sessionDTOSchema)
  .mutation(async ({ input, ctx }) => {
    const { session, email } = await prisma.$transaction(async (tx) => {
      const user = await consumePasswordResetToken(input.token, tx);
      if (!user) throw createInvalidTokenError();

      await setUserPassword(user.id, input.password, tx);
      if (input.disconnectApps) await revokeUserAppAccess(user.id, tx);

      const { count } = await tx.user.updateMany({
        where: {
          id: user.id,
          email: user.email,
        },
        data: {
          lastLogin: new Date(),
          emailVerifiedAt: new Date(),
        },
      });
      if (count === 0) throw createInvalidTokenError();

      return {
        session: await generateSession(user.id, SessionType.User, tx),
        email: user.email,
      };
    });

    metrics.userLogin.inc({
      auth_type: "password_reset",
    });

    try {
      await sendPasswordChangedEmail({
        toAddresses: [email],
        ccAddresses: [],
        language: ctx.language,
      });
    } catch (e) {
      Sentry.captureException(e);
    }

    return {
      token: session.token,
      userId: session.userId,
      email,
      isNewUser: false,
    } satisfies SessionDTO;
  });
