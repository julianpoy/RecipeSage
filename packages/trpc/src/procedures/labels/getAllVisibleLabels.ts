import { LabelSummary, labelSummarySchema } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { getVisibleLabels } from "@recipesage/util/server/db";
import { z } from "zod";

// TODO(old-apps): Remove when v4.1.x apps are no longer in use, newer apps use getLabels
export const getAllVisibleLabels = authenticatedProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/labels/getAllVisibleLabels",
      tags: ["labels"],
      summary:
        "Get all of the caller's labels. Older apps use this, use getLabels instead.",
      protect: true,
    },
  })
  .output(z.array(labelSummarySchema))
  .query(({ ctx }): Promise<LabelSummary[]> =>
    getVisibleLabels(ctx.session.userId, [ctx.session.userId]),
  );
