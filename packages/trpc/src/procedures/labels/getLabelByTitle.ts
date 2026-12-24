import { labelSummary, labelSummarySchema, prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { getLabelsWithAccessibleRecipeCounts } from "@recipesage/util/server/db";
import { TRPCError } from "@trpc/server";

export const getLabelByTitle = authenticatedProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/labels/getLabelByTitle",
      tags: ["labels"],
      summary: "Get a label by title",
      protect: true,
    },
  })
  .input(
    z.object({
      title: z.string(),
    }),
  )
  .output(labelSummarySchema)
  .query(async ({ ctx, input }) => {
    const label = await prisma.label.findUnique({
      where: {
        userId_title: {
          userId: ctx.session.userId,
          title: input.title,
        },
      },
      ...labelSummary,
    });

    if (!label) {
      throw new TRPCError({
        message: "A label with that title was not found",
        code: "NOT_FOUND",
      });
    }

    const [labelOfCaller] = await getLabelsWithAccessibleRecipeCounts(
      [label],
      ctx.session.userId,
    );
    return labelOfCaller;
  });
