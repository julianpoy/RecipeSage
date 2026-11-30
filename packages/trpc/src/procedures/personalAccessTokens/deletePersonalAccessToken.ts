import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { prisma } from "@recipesage/prisma";

export const deletePersonalAccessToken = authenticatedProcedure
  .input(
    z.object({
      id: z.uuid(),
    }),
  )
  .output(z.string())
  .mutation(async ({ ctx, input }) => {
    const { count } = await prisma.personalAccessToken.deleteMany({
      where: {
        id: input.id,
        userId: ctx.session.userId,
      },
    });

    if (count === 0) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Personal access token not found",
      });
    }

    return "Ok";
  });
