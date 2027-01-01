import { authenticatedProcedure } from "../../trpc";
import {
  WSBroadcastEventType,
  broadcastWSEventIgnoringErrors,
} from "@recipesage/util/server/general";
import { prisma } from "@recipesage/prisma";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  getFriendshipUserIds,
  getIsBlockBetweenUsers,
} from "@recipesage/util/server/db";
import {
  MEAL_PLAN_CUSTOM_MEAL_OPTIONS_LENGTH_LIMIT,
  MEAL_PLAN_TITLE_LENGTH_LIMIT,
} from "@recipesage/util/shared";

export const createMealPlan = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/mealPlans/createMealPlan",
      tags: ["mealPlans"],
      summary: "Create a meal plan",
      protect: true,
    },
  })
  .input(
    z.object({
      title: z.string().min(1).max(MEAL_PLAN_TITLE_LENGTH_LIMIT),
      collaboratorUserIds: z
        .array(z.uuid())
        .describe(
          "The users to share the meal plan with. They must be your friends.",
        ),
      customMealOptions: z
        .string()
        .max(MEAL_PLAN_CUSTOM_MEAL_OPTIONS_LENGTH_LIMIT)
        .nullable()
        .optional(),
    }),
  )
  .output(
    z.object({
      reference: z.uuid(),
      id: z.uuid(),
    }),
  )
  .mutation(async ({ ctx, input }) => {
    const [collaboratorUsers, isBlockBetweenUsers] = await Promise.all([
      prisma.user.findMany({
        where: {
          id: {
            in: input.collaboratorUserIds,
          },
        },
        select: {
          id: true,
        },
      }),
      getIsBlockBetweenUsers(ctx.session.userId, input.collaboratorUserIds),
    ]);

    if (
      collaboratorUsers.length < input.collaboratorUserIds.length ||
      isBlockBetweenUsers
    ) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "One or more of the collaborators you specified are not valid",
      });
    }

    const { friends } = await getFriendshipUserIds(ctx.session.userId);
    const nonFriendUserIds = input.collaboratorUserIds.filter(
      (userId) => userId !== ctx.session.userId && !friends.includes(userId),
    );
    if (nonFriendUserIds.length && ctx.appVersion) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "You can only share meal plans with your friends",
      });
    }

    const createdMealPlan = await prisma.$transaction(async (tx) => {
      await tx.friendship.createMany({
        data: nonFriendUserIds.flatMap((friendId) => [
          {
            userId: ctx.session.userId,
            friendId,
            sharesFriendsOnlyItemsWhenAccepted: false,
          },
          {
            userId: friendId,
            friendId: ctx.session.userId,
            sharesFriendsOnlyItemsWhenAccepted: false,
          },
        ]),
        skipDuplicates: true,
      });

      return tx.mealPlan.create({
        data: {
          title: input.title,
          customMealOptions: input.customMealOptions,
          userId: ctx.session.userId,
          collaboratorUsers: {
            createMany: {
              data: collaboratorUsers.map((collaboratorUser) => ({
                userId: collaboratorUser.id,
              })),
            },
          },
        },
      });
    });

    if (nonFriendUserIds.length) {
      for (const subscriberId of [ctx.session.userId, ...nonFriendUserIds]) {
        broadcastWSEventIgnoringErrors(
          subscriberId,
          WSBroadcastEventType.FriendshipsUpdated,
          {},
        );
      }
    }

    const reference = crypto.randomUUID();
    const notifyUsers = [createdMealPlan.userId, ...input.collaboratorUserIds];
    for (const notifyUser of notifyUsers) {
      broadcastWSEventIgnoringErrors(
        notifyUser,
        WSBroadcastEventType.MealPlanUpdated,
        {
          reference,
          mealPlanId: createdMealPlan.id,
        },
      );
    }

    return {
      reference,
      id: createdMealPlan.id,
    };
  });
