import { prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";

export const saveFCMToken = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/users/saveFCMToken",
      tags: ["users"],
      summary: "Register a Firebase Cloud Messaging token for the caller",
      protect: true,
    },
  })
  .input(
    z.object({
      fcmToken: z.string().min(1),
    }),
  )
  .output(z.string())
  .mutation(async ({ input, ctx }): Promise<string> => {
    await prisma.fCMToken.upsert({
      where: {
        token: input.fcmToken,
      },
      create: {
        token: input.fcmToken,
        userId: ctx.session.userId,
      },
      update: {
        userId: ctx.session.userId,
      },
    });

    return "Ok";
  });
