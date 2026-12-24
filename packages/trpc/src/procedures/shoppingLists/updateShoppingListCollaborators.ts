import { prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  ShoppingListAccessLevel,
  getAccessToShoppingList,
  getIsBlockBetweenUsers,
  lockUsers,
} from "@recipesage/util/server/db";
import {
  WSBroadcastEventType,
  broadcastWSEventIgnoringErrors,
} from "@recipesage/util/server/general";

export const updateShoppingListCollaborators = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/shoppingLists/updateShoppingListCollaborators",
      tags: ["shoppingLists"],
      summary:
        "Share a shopping list with more users, or stop sharing it with some, without changing the other collaborators",
      protect: true,
    },
  })
  .input(
    z.object({
      id: z.uuid(),
      addUserIds: z.array(z.uuid()).max(500).default([]),
      removeUserIds: z.array(z.uuid()).max(500).default([]),
    }),
  )
  .output(
    z.object({
      reference: z.uuid(),
      id: z.uuid(),
    }),
  )
  .mutation(async ({ ctx, input }) => {
    const access = await getAccessToShoppingList(ctx.session.userId, input.id);

    if (access.level !== ShoppingListAccessLevel.Owner) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Shopping list not found or you do not own it",
      });
    }

    const addUserIds = [...new Set(input.addUserIds)];
    await prisma.$transaction(
      async (tx) => {
        await lockUsers([ctx.session.userId, ...addUserIds], tx);

        const validUserCount = await tx.user.count({
          where: {
            id: {
              in: addUserIds,
              not: ctx.session.userId,
            },
          },
        });
        if (
          validUserCount !== addUserIds.length ||
          (await getIsBlockBetweenUsers(ctx.session.userId, addUserIds, tx))
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "One or more of the collaborators you specified are not valid",
          });
        }

        await tx.shoppingListCollaborator.deleteMany({
          where: {
            shoppingListId: input.id,
            userId: {
              in: input.removeUserIds,
            },
          },
        });
        await tx.shoppingListCollaborator.createMany({
          data: addUserIds.map((userId) => ({
            shoppingListId: input.id,
            userId,
          })),
          skipDuplicates: true,
        });
      },
      {
        timeout: 30000,
      },
    );

    const reference = crypto.randomUUID();
    for (const subscriberId of new Set([
      ...access.subscriberIds,
      ...addUserIds,
    ])) {
      broadcastWSEventIgnoringErrors(
        subscriberId,
        WSBroadcastEventType.ShoppingListUpdated,
        {
          reference,
          shoppingListId: input.id,
        },
      );
    }

    return {
      reference,
      id: input.id,
    };
  });
