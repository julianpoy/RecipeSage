import { prisma, SessionDTO, sessionDTOSchema } from "@recipesage/prisma";
import { publicProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import * as Sentry from "@sentry/node";
import {
  SessionType,
  generateSession,
  hashPasswordResetToken,
  metrics,
  revokeUserAppAccess,
  revokeUserSessions,
  saveUserPasswordHash,
  sendPasswordChangedEmail,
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
    const tokenHash = hashPasswordResetToken(input.token);

    const { session, email } = await prisma.$transaction(async (tx) => {
      const resetToken = await tx.passwordResetToken.findFirst({
        where: {
          tokenHash,
          expires: {
            gt: new Date(),
          },
        },
        select: {
          userId: true,
          user: {
            select: {
              email: true,
              emailVerifiedAt: true,
            },
          },
        },
      });

      if (!resetToken) throw createInvalidTokenError();

      const { count } = await tx.passwordResetToken.deleteMany({
        where: {
          tokenHash,
        },
      });

      if (count === 0) throw createInvalidTokenError();

      await saveUserPasswordHash(resetToken.userId, input.password, tx);
      await revokeUserSessions(resetToken.userId, tx);
      if (input.disconnectApps || !resetToken.user.emailVerifiedAt) {
        await revokeUserAppAccess(resetToken.userId, tx);
      }

      await tx.user.update({
        where: {
          id: resetToken.userId,
        },
        data: {
          lastLogin: new Date(),
          emailVerifiedAt: resetToken.user.emailVerifiedAt ?? new Date(),
        },
      });

      return {
        session: await generateSession(resetToken.userId, SessionType.User, tx),
        email: resetToken.user.email,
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
