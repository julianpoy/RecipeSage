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
    const user = await prisma.user.findFirst({
      where: {
        email: input.email.toLowerCase(),
      },
    });

    if (!user) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "An account with that email address was not found",
      });
    }

    let resetLink: string;
    if (config.passwordReset.useLegacyLinks) {
      const session = await generateSession(user.id, SessionType.User);
      resetLink = getAppUrl(`/settings/account?token=${session.token}`);
    } else {
      const token = await generatePasswordResetToken(user.id);
      resetLink = getAppUrl(`/reset-password?token=${token}`);
    }

    await sendPasswordResetEmail({
      toAddresses: [user.email],
      ccAddresses: [],
      resetLink,
      language: ctx.language,
    });

    return "Email sent";
  });
