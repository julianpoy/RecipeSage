import type { z } from "zod";
import {
  getRecipeConstraintsWhere,
  getRecipeIdsByLastMadeAt,
  getFriendshipIds,
  convertPrismaRecipeSummaryLitesToRecipeSummaryLites,
  type RecipeConstraints,
} from "@recipesage/util/server/db";
import { TRPCError } from "@trpc/server";
import { prisma, recipeSummaryLite, Prisma } from "@recipesage/prisma";
import type {
  getRecipesInputSchema,
  recipeListOutputSchema,
} from "./recipeListSchemas";

export const listRecipes = async (
  input: z.infer<typeof getRecipesInputSchema>,
  {
    viewerUserId,
    labelUserIds,
  }: {
    viewerUserId: string | undefined;
    // TODO(old-apps): Make this required when getRecipes is removed, because only getRecipesV2 passes it
    labelUserIds?: string[];
  },
): Promise<z.infer<typeof recipeListOutputSchema>> => {
  const userIds: string[] = [];
  if (input.userIds) userIds.push(...input.userIds);
  else if (viewerUserId) userIds.push(viewerUserId);
  else
    throw new TRPCError({
      message: "Must pass userIds or be logged in",
      code: "UNAUTHORIZED",
    });

  let friendIds: Set<string> | undefined;
  if (viewerUserId) {
    const friendships = await getFriendshipIds(viewerUserId);
    friendIds = new Set(friendships.friends);
    if (input.includeAllFriends) {
      userIds.push(...friendships.friends);
    }
  }

  const constraints = {
    sessionUserId: viewerUserId,
    userIds,
    labelUserIds,
    friendIds,
    folder: input.folder,
    recipeIds: input.recipeIds,
    labels: input.labels,
    labelIntersection: input.labelIntersection,
    ratings: input.ratings,
    nutritionFilter: input.nutritionFilter,
  } satisfies RecipeConstraints;

  const where = await getRecipeConstraintsWhere(constraints);

  if (!where) return { recipes: [], totalCount: 0 };

  // TODO(ratings-move): Use this for all lists sorted by lastMadeAt when the owner's lastMadeAt is in RecipePersonalDetails
  const includesOtherUsers = userIds.some((userId) => userId !== viewerUserId);
  if (input.orderBy === "lastMadeAt" && includesOtherUsers) {
    const [totalCount, recipeIds] = await Promise.all([
      prisma.recipe.count({ where }),
      getRecipeIdsByLastMadeAt({
        constraints,
        orderDirection: input.orderDirection,
        offset: input.offset,
        limit: input.limit,
      }),
    ]);
    const recipes = await prisma.recipe.findMany({
      where: {
        id: {
          in: recipeIds,
        },
      },
      ...recipeSummaryLite,
    });
    const recipesById = new Map(recipes.map((recipe) => [recipe.id, recipe]));

    return {
      recipes: convertPrismaRecipeSummaryLitesToRecipeSummaryLites(
        recipeIds.flatMap((recipeId) => recipesById.get(recipeId) ?? []),
        viewerUserId,
      ),
      totalCount,
    };
  }

  const primaryOrderBy: Prisma.RecipeOrderByWithRelationInput =
    input.orderBy === "lastMadeAt"
      ? { lastMadeAt: { sort: input.orderDirection, nulls: "last" } }
      : { [input.orderBy]: input.orderDirection };

  const [totalCount, recipes] = await Promise.all([
    prisma.recipe.count({ where }),
    prisma.recipe.findMany({
      where,
      ...recipeSummaryLite,
      orderBy: [primaryOrderBy, { id: "asc" }],
      skip: input.offset,
      take: input.limit,
    }),
  ]);

  return {
    recipes: convertPrismaRecipeSummaryLitesToRecipeSummaryLites(
      recipes,
      viewerUserId,
    ),
    totalCount,
  };
};
