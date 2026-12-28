import {
  prisma,
  profileItemSummary,
  profileItemSummarySchema,
  profileItemTypeSchema,
  profileItemVisibilitySchema,
  recipeShareSummary,
  RecipeShareType,
} from "@recipesage/prisma";
import { publicProcedure } from "../../trpc";
import {
  getFriendOfUserWhere,
  getRecipeShareTargetKey,
} from "@recipesage/util/server/db";
import { translate } from "@recipesage/util/server/general";
import { z } from "zod";
import { PROFILE_ITEM_TYPE_BY_SHARE_TYPE } from "./PROFILE_ITEM_TYPE_BY_SHARE_TYPE";

// TODO(old-apps): Remove when v4.1.x apps are no longer in use
export const getVisibleUserProfileItems = publicProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/users/getVisibleUserProfileItems",
      tags: ["users"],
      summary:
        "Get the profile items of a user that the caller can see (deprecated)",
      description: "Use getPublicUserProfileItems instead.",
      deprecated: true,
      protect: false,
    },
  })
  .input(
    z.object({
      userId: z.uuid(),
    }),
  )
  .output(
    z.array(
      profileItemSummarySchema.extend({
        visibility: profileItemVisibilitySchema,
      }),
    ),
  )
  .query(async ({ input, ctx }) => {
    const callerUserId = ctx.session?.userId;
    const isOwnProfile = callerUserId === input.userId;

    const profileUser = await prisma.user.findUnique({
      where: {
        id: input.userId,
      },
      select: {
        enableProfile: true,
      },
    });
    if (!isOwnProfile && !profileUser?.enableProfile) return [];

    const profileItems = await prisma.profileItem.findMany({
      where: {
        userId: input.userId,
      },
      orderBy: {
        order: "asc",
      },
      select: {
        ...profileItemSummary.select,
        visibility: true,
      },
    });
    const visibleItems = profileItems
      .filter((item) => isOwnProfile || item.visibility === "public")
      .map((item) => ({
        ...item,
        type: profileItemTypeSchema.parse(item.type),
        visibility: profileItemVisibilitySchema.parse(item.visibility),
      }));
    if (isOwnProfile || !callerUserId) return visibleItems;

    const recipeShares = await prisma.recipeShare.findMany({
      where: {
        ownerUserId: input.userId,
        recipientUserId: callerUserId,
        ownerUser: getFriendOfUserWhere(callerUserId),
      },
      ...recipeShareSummary,
      orderBy: [{ type: "asc" }, { createdAt: "asc" }],
    });
    const allRecipesTitle = await translate(
      ctx.language,
      "pages.addProfileItem.type.allRecipes",
    );
    const friendsOnlyTitleByTarget = new Map(
      profileItems
        .filter((item) => item.visibility === "friends-only")
        .map((item) => [
          item.recipe?.id ?? item.label?.id ?? RecipeShareType.ALL_RECIPES,
          item.title,
        ]),
    );

    return [
      ...visibleItems,
      ...recipeShares.map((recipeShare, idx) => ({
        id: recipeShare.id,
        userId: input.userId,
        title:
          friendsOnlyTitleByTarget.get(
            getRecipeShareTargetKey({
              type: recipeShare.type,
              recipeId: recipeShare.recipe?.id ?? null,
              labelId: recipeShare.label?.id ?? null,
            }),
          ) ??
          recipeShare.recipe?.title ??
          recipeShare.label?.title ??
          allRecipesTitle,
        type: PROFILE_ITEM_TYPE_BY_SHARE_TYPE[recipeShare.type],
        visibility: "friends-only" as const,
        order: visibleItems.length + idx,
        recipe: recipeShare.recipe,
        label: recipeShare.label,
      })),
    ];
  });
