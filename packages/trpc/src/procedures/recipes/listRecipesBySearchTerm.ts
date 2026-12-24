import type { z } from "zod";
import {
  convertPrismaRecipeSummaryLitesToRecipeSummaryLites,
  getFriendshipIds,
} from "@recipesage/util/server/db";
import { sortRecipeImages } from "@recipesage/util/server/general";
import { searchRecipeIds } from "@recipesage/util/server/search";
import { TRPCError } from "@trpc/server";
import { prismaReplica, recipeSummaryLite } from "@recipesage/prisma";
import type { searchRecipesInputSchema } from "./searchRecipesInputSchema";
import type { recipeListOutputSchema } from "./recipeListOutputSchema";

export const listRecipesBySearchTerm = async (
  input: z.infer<typeof searchRecipesInputSchema>,
  {
    viewerUserId,
    labelUserIds,
  }: {
    viewerUserId: string | undefined;
    // TODO(old-apps): Make this required when searchRecipes is removed, because only searchRecipesV2 passes it
    labelUserIds?: string[];
  },
): Promise<z.infer<typeof recipeListOutputSchema>> => {
  const userIds: string[] = [];
  if (input.userIds) userIds.push(...input.userIds);
  else if (viewerUserId) userIds.push(viewerUserId);
  else
    throw new TRPCError({
      message: "Must pass userIds or be logged in",
      code: "BAD_REQUEST",
    });

  let friendIds: Set<string> | undefined;
  if (viewerUserId && input.includeAllFriends) {
    const friendships = await getFriendshipIds(viewerUserId);
    friendIds = new Set(friendships.friends);
    userIds.push(...friendships.friends);
  }

  const rankedIds = await searchRecipeIds({
    constraints: {
      sessionUserId: viewerUserId,
      userIds,
      labelUserIds,
      friendIds,
      folder: input.folder,
      labels: input.labels,
      labelIntersection: input.labelIntersection,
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

  const recipeSummaryLites =
    convertPrismaRecipeSummaryLitesToRecipeSummaryLites(recipes, viewerUserId);
  const recipesById = new Map(
    recipeSummaryLites.map((recipe) => [recipe.id, recipe]),
  );

  const results = rankedIds.flatMap((rankedId) => {
    const recipe = recipesById.get(rankedId);
    return recipe ? [sortRecipeImages(recipe)] : [];
  });

  return {
    recipes: results,
    totalCount: results.length,
  };
};
