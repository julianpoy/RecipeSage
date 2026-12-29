import { prisma } from "@recipesage/prisma";
import { publicProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  SessionType,
  config,
  generatePasswordResetToken,
  generateSession,
  getAppUrl,
  sendPasswordResetEmail,
} from "@recipesage/util/server/general";
import { lockUserByEmail } from "@recipesage/util/server/db";

export const forgotPassword = publicProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/users/forgotPassword",
      tags: ["users"],
      summary: "Send a password-reset email to the given address",
      protect: false,
    },
  })
  .input(
    z.object({
      email: z.string(),
    }),
  )
  .output(z.string())
  .mutation(async ({ input, ctx }) => {
    const { user, resetLink } = await prisma.$transaction(async (tx) => {
      const email = input.email.toLowerCase();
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

      if (config.passwordReset.useLegacyLinks) {
        const session = await generateSession(user.id, SessionType.User, tx);
        return {
          user,
          resetLink: getAppUrl(`/settings/account?token=${session.token}`),
        };
      }

      const token = await generatePasswordResetToken(user.id, tx);
      return {
        user,
        resetLink: getAppUrl(`/reset-password?token=${token}`),
      };
    });

    await sendPasswordResetEmail({
      toAddresses: [user.email],
      ccAddresses: [],
      resetLink,
      language: ctx.language,
    });

    return "Email sent";
  });
