import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { prisma } from "@recipesage/prisma";

export const revokeOAuthConnection = authenticatedProcedure
  .input(
    z.object({
      id: z.string().min(1).max(255),
    }),
  )
  .output(z.string())
  .mutation(async ({ ctx, input }) => {
    const grant = await prisma.oAuthRecord.findUnique({
      where: {
        model_id: {
          model: "Grant",
          id: input.id,
        },
      },
      select: {
        userId: true,
      },
    });

    if (!grant || grant.userId !== ctx.session.userId) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Connection not found",
      });
    }

    await prisma.$transaction([
      prisma.oAuthRecord.deleteMany({
        where: {
          grantId: input.id,
        },
      }),
      prisma.oAuthRecord.deleteMany({
        where: {
          model: "Grant",
          id: input.id,
        },
      }),
    ]);

    return "Ok";
  });
