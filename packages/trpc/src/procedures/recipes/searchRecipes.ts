import { publicProcedure } from "../../trpc";
import { z } from "zod";
import { getFriendshipUserIds } from "@recipesage/util/server/db";
import {
  sortRecipeImages,
  convertPrismaRecipeSummaryLitesToRecipeSummaryLites,
} from "@recipesage/util/server/general";
import { searchRecipeIds } from "@recipesage/util/server/search";
import { TRPCError } from "@trpc/server";
import {
  nutritionFilterSchema,
  prismaReplica,
  recipeSummaryLite,
  recipeSummaryLiteSchema,
} from "@recipesage/prisma";
import { SEARCH_TERM_LENGTH_LIMIT } from "@recipesage/util/shared";

export const searchRecipes = publicProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipes/searchRecipes",
      tags: ["recipes"],
      summary: "Full-text search over recipes",
      protect: false,
    },
  })
  .input(
    z.object({
      searchTerm: z.string().min(1).max(SEARCH_TERM_LENGTH_LIMIT),
      userIds: z.array(z.uuid()).max(10).optional(),
      folder: z.enum(["main", "inbox"]),
      labels: z.array(z.string()).optional(),
      labelIntersection: z.boolean().optional(),
      includeAllFriends: z.boolean().optional(),
      ratings: z
        .array(z.union([z.number().int().min(0).max(5), z.null()]))
        .optional(),
      nutritionFilter: nutritionFilterSchema.optional(),
    }),
  )
  .output(
    z.object({
      recipes: z.array(recipeSummaryLiteSchema),
      totalCount: z.number().int(),
    }),
  )
  .query(async ({ ctx, input }) => {
    if (input.userIds && input.includeAllFriends) {
      throw new TRPCError({
        message: "userIds and includeAllFriends can't be used together",
        code: "BAD_REQUEST",
      });
    }

    const userIds: string[] = [];
    if (input.userIds) userIds.push(...input.userIds);
    else if (ctx.session) userIds.push(ctx.session.userId);
    else
      throw new TRPCError({
        message: "Must pass userIds or be logged in",
        code: "BAD_REQUEST",
      });

    let friendIds: Set<string> | undefined;
    if (ctx.session?.userId && input.includeAllFriends) {
      const friendships = await getFriendshipUserIds(ctx.session.userId);
      friendIds = new Set(friendships.friends);
      userIds.push(...friendships.friends);
    }

    const rankedIds = await searchRecipeIds({
      constraints: {
        sessionUserId: ctx.session?.userId,
        userIds,
        friendIds,
        folder: input.folder,
        labelFilter: input.labels && {
          titles: input.labels,
          mustMatchAll: input.labelIntersection,
          labelOwner: input.userIds ? "recipeOwner" : "sessionUser",
        },
        ratings: input.ratings,
        nutritionFilter: input.nutritionFilter,
      },
      queryString: input.searchTerm,
    });

    if (!rankedIds.length) return { recipes: [], totalCount: 0 };

    const recipes = await prismaReplica.recipe.findMany({
      where: {
        id: { in: rankedIds },
      },
      ...recipeSummaryLite,
    });

    const recipesById = new Map(
      convertPrismaRecipeSummaryLitesToRecipeSummaryLites(
        recipes,
        ctx.session?.userId,
      ).map((recipe) => [recipe.id, recipe]),
    );

    const results = rankedIds.flatMap((rankedId) => {
      const recipe = recipesById.get(rankedId);
      return recipe ? [sortRecipeImages(recipe)] : [];
    });

    return {
      recipes: results,
      totalCount: results.length,
    };
  });
