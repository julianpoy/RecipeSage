import {
  ClipFetchError,
  ClipTimeoutError,
  clipUrl,
  isRecipeRecognitionSuccess,
  recordCreditsSpent,
} from "@recipesage/util/server/general";
import { authenticatedProcedure } from "../../trpc";
import { assertCreditsAvailableTrpc } from "@recipesage/util/server/trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { standardizedRecipeImportEntryForWebSchema } from "@recipesage/prisma";

export const getRecipeFromUrl = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/clip/getRecipeFromUrl",
      tags: ["clip"],
      summary: "Clip a recipe from a URL",
      protect: true,
    },
  })
  .input(
    z.object({
      url: z.string().trim().min(1).max(2048),
    }),
  )
  .output(standardizedRecipeImportEntryForWebSchema)
  .mutation(async ({ ctx, input }) => {
    await assertCreditsAvailableTrpc(ctx.session.userId, "clipUrl");

    let results;
    try {
      results = await clipUrl(input.url);
    } catch (e) {
      if (e instanceof ClipTimeoutError || e instanceof ClipFetchError) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Failed to reach target site",
          cause: e,
        });
      }
      throw e;
    }

    if (isRecipeRecognitionSuccess(results.recipe)) {
      await recordCreditsSpent(ctx.session.userId, "clipUrl");
    }

    return {
      ...results,
      images: results.images.filter(
        (image): image is string => typeof image === "string",
      ),
    };
  });
