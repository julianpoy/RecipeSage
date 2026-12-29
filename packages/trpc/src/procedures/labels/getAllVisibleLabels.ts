import { labelSummarySchema, prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { getLabelSummarySelectWithVisibleRecipeCount } from "@recipesage/util/server/db";
import { z } from "zod";

// TODO(old-apps): Remove when v4.1.x apps are no longer in use
export const getAllVisibleLabels = authenticatedProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/labels/getAllVisibleLabels",
      tags: ["labels"],
      summary: "Get all of the caller's labels (deprecated)",
      description: "Use getLabels instead.",
      deprecated: true,
      protect: true,
    },
  })
  .output(z.array(labelSummarySchema))
  .query(async ({ ctx }) =>
    prisma.label.findMany({
      where: {
        userId: ctx.session.userId,
      },
      ...(await getLabelSummarySelectWithVisibleRecipeCount(
        ctx.session.userId,
      )),
      orderBy: {
        title: "asc",
      },
    }),
  );
