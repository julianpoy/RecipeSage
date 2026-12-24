import {
  prisma,
  profileItemSummary,
  profileItemSummarySchema,
} from "@recipesage/prisma";
import { publicProcedure } from "../../trpc";
import { convertPrismaProfileItemsToProfileItemSummaries } from "@recipesage/util/server/db";
import { z } from "zod";

export const getVisibleUserProfileItemsV2 = publicProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/users/getVisibleUserProfileItemsV2",
      tags: ["users"],
      summary: "Get the items on a user's public profile",
      protect: false,
    },
  })
  .input(
    z.object({
      userId: z.uuid(),
    }),
  )
  .output(z.array(profileItemSummarySchema))
  .query(async ({ input, ctx }) => {
    const contextUserId = ctx.session?.userId;
    const isOwnProfile = contextUserId === input.userId;

    if (!isOwnProfile) {
      const profileUser = await prisma.user.findUnique({
        where: {
          id: input.userId,
        },
        select: {
          enableProfile: true,
        },
      });

      if (!profileUser?.enableProfile) {
        return [];
      }
    }

    const profileItems = await prisma.profileItem.findMany({
      where: {
        userId: input.userId,
        // TODO(old-apps): Remove this filter when the friends-only items are deleted
        visibility: "public",
      },
      orderBy: {
        order: "asc",
      },
      ...profileItemSummary,
    });

    return convertPrismaProfileItemsToProfileItemSummaries(profileItems);
  });
