import { publicProcedure } from "../../trpc";
import { z } from "zod";
import {
  getRecipeConstraintsWhere,
  getRecipeIdsByLastMadeAt,
  getFriendshipIds,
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
      summary:
        "List recipes for one or more users with filters and paging. Labels are the caller's own labels, or the labels of userIds if it is provided.",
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
      userIds: z.array(z.uuid()).optional(),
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
    const userIds: string[] = [];
    if (input.userIds) userIds.push(...input.userIds);
    else if (ctx.session) userIds.push(ctx.session.userId);
    else
      throw new TRPCError({
        message: "Must pass userIds or be logged in",
        code: "UNAUTHORIZED",
      });

    const labelUserIds = [...userIds];
    let friendIds: Set<string> | undefined;
    if (ctx.session?.userId) {
      const friendships = await getFriendshipIds(ctx.session.userId);
      friendIds = new Set(friendships.friends);
      if (input.includeAllFriends) {
        userIds.push(...friendships.friends);
      }
    }

    const constraints = {
      sessionUserId: ctx.session?.userId,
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

    if (input.orderBy === "lastMadeAt") {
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
          ctx.session?.userId,
        ),
        totalCount,
      };
    }

    const [totalCount, recipes] = await Promise.all([
      prisma.recipe.count({ where }),
      prisma.recipe.findMany({
        where,
        ...recipeSummaryLite,
        orderBy: [{ [input.orderBy]: input.orderDirection }, { id: "asc" }],
        skip: input.offset,
        take: input.limit,
      }),
    ]);

    return {
      recipes: convertPrismaRecipeSummaryLitesToRecipeSummaryLites(
        recipes,
        ctx.session?.userId,
      ),
      totalCount,
    };
  });
