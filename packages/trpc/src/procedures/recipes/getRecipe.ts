import {
  prisma,
  recipeAccessLevelSchema,
  recipeSummary,
  recipeSummarySchema,
} from "@recipesage/prisma";
import { publicProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  convertPrismaRecipeSummaryToRecipeSummary,
  getAccessToRecipe,
  personalizeRecipeSummaries,
} from "@recipesage/util/server/db";

export const getRecipe = publicProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/recipes/getRecipe",
      tags: ["recipes"],
      summary: "Fetch a single recipe by id",
      protect: true,
    },
  })
  .input(
    z.object({
      id: z.uuid(),
    }),
  )
  .output(
    recipeSummarySchema.extend({
      accessLevel: recipeAccessLevelSchema,
    }),
  )
  .query(async ({ ctx, input }) => {
    const recipe = await prisma.recipe.findUnique({
      where: {
        id: input.id,
      },
      ...recipeSummary,
    });

    if (!recipe) {
      throw new TRPCError({
        message: "Recipe not found",
        code: "NOT_FOUND",
      });
    }

    const recipeSummaryForOwner =
      convertPrismaRecipeSummaryToRecipeSummary(recipe);
    if (!ctx.session) return { ...recipeSummaryForOwner, accessLevel: "none" };

    const accessLevel = await getAccessToRecipe(ctx.session.userId, recipe.id);
    if (accessLevel === "none") {
      return { ...recipeSummaryForOwner, accessLevel };
    }

    const [personalizedRecipe] = await personalizeRecipeSummaries(
      [recipeSummaryForOwner],
      ctx.session.userId,
    );
    return { ...personalizedRecipe, accessLevel };
  });
