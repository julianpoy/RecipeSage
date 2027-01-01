import { prisma, type Prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import {
  WSBroadcastEventType,
  broadcastWSEventIgnoringErrors,
} from "@recipesage/util/server/general";

export const deleteFriendship = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/users/deleteFriendship",
      tags: ["users"],
      summary:
        "Remove the friendship between the caller and another user in both directions, and stop sharing recipes, shopping lists and meal plans with each other",
      protect: true,
    },
  })
  .input(
    z.object({
      friendId: z.uuid(),
    }),
  )
  .output(z.string())
  .mutation(async ({ input, ctx }): Promise<string> => {
    const shoppingListCollaboratorWhere = {
      OR: [
        {
          userId: input.friendId,
          shoppingList: {
            userId: ctx.session.userId,
          },
        },
        {
          userId: ctx.session.userId,
          shoppingList: {
            userId: input.friendId,
          },
        },
      ],
    } satisfies Prisma.ShoppingListCollaboratorWhereInput;

    const mealPlanCollaboratorWhere = {
      OR: [
        {
          userId: input.friendId,
          mealPlan: {
            userId: ctx.session.userId,
          },
        },
        {
          userId: ctx.session.userId,
          mealPlan: {
            userId: input.friendId,
          },
        },
      ],
    } satisfies Prisma.MealPlanCollaboratorWhereInput;

    const { shoppingListCollaborators, mealPlanCollaborators } =
      await prisma.$transaction(async (tx) => {
        await tx.friendship.deleteMany({
          where: {
            OR: [
              {
                userId: ctx.session.userId,
                friendId: input.friendId,
              },
              {
                userId: input.friendId,
                friendId: ctx.session.userId,
              },
            ],
          },
        });

        const shoppingListCollaborators =
          await tx.shoppingListCollaborator.findMany({
            where: shoppingListCollaboratorWhere,
            select: {
              shoppingListId: true,
              shoppingList: {
                select: {
                  userId: true,
                  collaboratorUsers: {
                    select: {
                      userId: true,
                    },
                  },
                },
              },
            },
          });
        await tx.shoppingListCollaborator.deleteMany({
          where: shoppingListCollaboratorWhere,
        });

        const mealPlanCollaborators = await tx.mealPlanCollaborator.findMany({
          where: mealPlanCollaboratorWhere,
          select: {
            mealPlanId: true,
            mealPlan: {
              select: {
                userId: true,
                collaboratorUsers: {
                  select: {
                    userId: true,
                  },
                },
              },
            },
          },
        });
        await tx.mealPlanCollaborator.deleteMany({
          where: mealPlanCollaboratorWhere,
        });

        return {
          shoppingListCollaborators,
          mealPlanCollaborators,
        };
      });

    const reference = crypto.randomUUID();
    for (const { shoppingListId, shoppingList } of shoppingListCollaborators) {
      const subscriberIds = [
        shoppingList.userId,
        ...shoppingList.collaboratorUsers.map(
          (collaboratorUser) => collaboratorUser.userId,
        ),
      ];
      for (const subscriberId of subscriberIds) {
        broadcastWSEventIgnoringErrors(
          subscriberId,
          WSBroadcastEventType.ShoppingListUpdated,
          {
            reference,
            shoppingListId,
          },
        );
      }
    }
    for (const { mealPlanId, mealPlan } of mealPlanCollaborators) {
      const subscriberIds = [
        mealPlan.userId,
        ...mealPlan.collaboratorUsers.map(
          (collaboratorUser) => collaboratorUser.userId,
        ),
      ];
      for (const subscriberId of subscriberIds) {
        broadcastWSEventIgnoringErrors(
          subscriberId,
          WSBroadcastEventType.MealPlanUpdated,
          {
            reference,
            mealPlanId,
          },
        );
      }
    }
    for (const subscriberId of [ctx.session.userId, input.friendId]) {
      broadcastWSEventIgnoringErrors(
        subscriberId,
        WSBroadcastEventType.FriendshipsUpdated,
        {},
      );
    }

    return "Ok";
  });
