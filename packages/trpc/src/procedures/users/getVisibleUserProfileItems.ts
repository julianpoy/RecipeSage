import {
  prisma,
  profileItemSummary,
  profileItemSummarySchema,
  profileItemTypeSchema,
  profileItemVisibilitySchema,
  recipeShareSummary,
} from "@recipesage/prisma";
import { publicProcedure } from "../../trpc";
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
        ownerUser: {
          incomingFriendships: {
            some: {
              userId: callerUserId,
            },
          },
        },
      },
      ...recipeShareSummary,
      orderBy: [{ type: "asc" }, { createdAt: "asc" }],
    });
    const allRecipesTitle = await translate(
      ctx.language,
      "pages.addProfileItem.type.allRecipes",
    );
    const friendsOnlyItems = profileItems.filter(
      (item) => item.visibility === "friends-only",
    );

    return [
      ...visibleItems,
      ...recipeShares.map(({ id, type, recipe, label }, idx) => {
        const itemType = PROFILE_ITEM_TYPE_BY_SHARE_TYPE[type];
        const friendsOnlyItem = friendsOnlyItems.find(
          (item) =>
            item.type === itemType &&
            item.recipe?.id === recipe?.id &&
            item.label?.id === label?.id,
        );
        return {
          id,
          userId: input.userId,
          title:
            friendsOnlyItem?.title ??
            recipe?.title ??
            label?.title ??
            allRecipesTitle,
          type: itemType,
          visibility: "friends-only" as const,
          order: visibleItems.length + idx,
          recipe,
          label,
        };
      }),
    ];
  });
