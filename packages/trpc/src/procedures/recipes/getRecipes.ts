import { publicProcedure } from "../../trpc";
import { z } from "zod";
import {
  getRecipeConstraintsWhere,
  getRecipeIdsByLastMadeAt,
  getFriendshipUserIds,
  type RecipeConstraints,
} from "@recipesage/util/server/db";
import { convertPrismaRecipeSummaryLitesToRecipeSummaryLites } from "@recipesage/util/server/general";
import { TRPCError } from "@trpc/server";
import {
  nutritionFilterSchema,
  recipeSummaryLiteSchema,
  prisma,
  recipeSummaryLite,
} from "@recipesage/prisma";

export const getRecipes = publicProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipes/getRecipes",
      tags: ["recipes"],
      summary: "List recipes for one or more users with filters and paging",
      description:
        "Callable without authentication when userIds is provided. Responds 401 if neither userIds nor a session token is supplied.",
      protect: false,
      errorResponses: {
        400: "Invalid input data",
        401: "Neither userIds nor a session was provided",
        500: "Internal server error",
      },
    },
  })
  .input(
    z.object({
      userIds: z.array(z.uuid()).max(10).optional(),
      folder: z.enum(["main", "inbox"]),
      orderBy: z.enum(["title", "createdAt", "updatedAt", "lastMadeAt"]),
      orderDirection: z.enum(["asc", "desc"]),
      offset: z.number().min(0),
      limit: z.number().min(1).max(200),
      recipeIds: z.array(z.uuid()).optional(),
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
        code: "UNAUTHORIZED",
      });

    let friendIds: Set<string> | undefined;
    if (ctx.session?.userId) {
      const friendships = await getFriendshipUserIds(ctx.session.userId);
      friendIds = new Set(friendships.friends);
      if (input.includeAllFriends) {
        userIds.push(...friendships.friends);
      }
    }

    const constraints = {
      sessionUserId: ctx.session?.userId,
      userIds,
      friendIds,
      folder: input.folder,
      recipeIds: input.recipeIds,
      labelFilter: input.labels && {
        titles: input.labels,
        mustMatchAll: input.labelIntersection,
        labelOwner: input.userIds ? "recipeOwner" : "sessionUser",
      },
      ratings: input.ratings,
      nutritionFilter: input.nutritionFilter,
    } satisfies RecipeConstraints;

    const where = await getRecipeConstraintsWhere(constraints);

    if (!where) return { recipes: [], totalCount: 0 };

    const { orderBy, orderDirection, offset, limit } = input;
    const getRecipeIds = async (): Promise<string[]> => {
      if (orderBy === "lastMadeAt") {
        return getRecipeIdsByLastMadeAt({
          constraints,
          orderDirection,
          offset,
          limit,
        });
      }

      const recipes = await prisma.recipe.findMany({
        where,
        select: {
          id: true,
        },
        orderBy: [{ [orderBy]: orderDirection }, { id: "asc" }],
        skip: offset,
        take: limit,
      });
      return recipes.map((recipe) => recipe.id);
    };
    const [totalCount, recipeIds] = await Promise.all([
      prisma.recipe.count({ where }),
      getRecipeIds(),
    ]);

    const recipes = await prisma.recipe.findMany({
      where: {
        id: {
          in: recipeIds,
        },
      },
      ...recipeSummaryLite,
    });
    const recipesById = new Map(
      convertPrismaRecipeSummaryLitesToRecipeSummaryLites(
        recipes,
        ctx.session?.userId,
      ).map((recipe) => [recipe.id, recipe]),
    );

    return {
      recipes: recipeIds.flatMap((recipeId) => recipesById.get(recipeId) ?? []),
      totalCount,
    };
  });
