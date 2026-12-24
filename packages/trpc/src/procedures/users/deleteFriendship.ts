import { prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import {
  WSBroadcastEventType,
  broadcastWSEventIgnoringErrors,
} from "@recipesage/util/server/general";
import {
  lockUsers,
  deleteRecipeSharesBetweenUsers,
} from "@recipesage/util/server/db";

export const deleteFriendship = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/users/deleteFriendship",
      tags: ["users"],
      summary:
        "Remove the friendship between the caller and another user in both directions",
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
    await prisma.$transaction(
      async (tx) => {
        await lockUsers([ctx.session.userId, input.friendId], tx);
        await deleteRecipeSharesBetweenUsers(
          ctx.session.userId,
          input.friendId,
          tx,
        );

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
      },
      {
        timeout: 30000,
      },
    );

    for (const subscriberId of [ctx.session.userId, input.friendId]) {
      broadcastWSEventIgnoringErrors(
        subscriberId,
        WSBroadcastEventType.FriendshipsUpdated,
        {},
      );
    }

    return "Ok";
  });
