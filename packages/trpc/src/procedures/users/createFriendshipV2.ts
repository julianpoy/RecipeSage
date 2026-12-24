import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { saveFriendship } from "./saveFriendship";

export const createFriendshipV2 = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/users/createFriendshipV2",
      tags: ["users"],
      summary:
        "Create a friendship from the caller to another user, accepting an incoming request if one exists",
      protect: true,
    },
  })
  .input(
    z.object({
      friendId: z.uuid(),
    }),
  )
  .output(z.string())
  .mutation(({ input, ctx }) =>
    saveFriendship(
      { userId: ctx.session.userId, friendId: input.friendId },
      { sharesFriendsOnlyItems: false },
    ),
  );
