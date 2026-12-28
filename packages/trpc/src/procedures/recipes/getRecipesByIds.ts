import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import {
  getFriendshipUserIds,
  getRecipeConstraintsWhere,
} from "@recipesage/util/server/db";
import { convertPrismaRecipeSummariesToRecipeSummaries } from "@recipesage/util/server/general";
import { prisma, recipeSummary, recipeSummarySchema } from "@recipesage/prisma";

export const getRecipesByIds = authenticatedProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/recipes/getRecipesByIds",
      tags: ["recipes"],
      summary: "Fetch up to 100 recipes by id",
      protect: true,
    },
  })
  .input(
    z.object({
      ids: z.array(z.uuid()).max(100),
    }),
  )
  .output(z.array(recipeSummarySchema))
  .query(async ({ ctx, input }) => {
    const userIds = [ctx.session.userId];
    const friendships = await getFriendshipUserIds(ctx.session.userId);
    userIds.push(...friendships.friends);

    const where = await getRecipeConstraintsWhere({
      sessionUserId: ctx.session.userId,
      userIds,
      friendIds: new Set(friendships.friends),
      recipeIds: input.ids,
    });

    if (!where) return [];

    const recipes = await prisma.recipe.findMany({
      where,
      ...recipeSummary,
    });

    return convertPrismaRecipeSummariesToRecipeSummaries(
      recipes,
      ctx.session.userId,
    );
  });
