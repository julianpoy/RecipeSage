import { labelSummarySchema, prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { getLabelSummaryWithVisibleRecipeCount } from "@recipesage/util/server/db";

export const getLabels = authenticatedProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/labels/getLabels",
      tags: ["labels"],
      summary: "Get all of the caller's labels",
      protect: true,
    },
  })
  .output(z.array(labelSummarySchema))
  .query(async ({ ctx }) => {
    return prisma.label.findMany({
      where: {
        userId: ctx.session.userId,
      },
      ...(await getLabelSummaryWithVisibleRecipeCount(ctx.session.userId)),
      orderBy: {
        title: "asc",
      },
    });
  });
