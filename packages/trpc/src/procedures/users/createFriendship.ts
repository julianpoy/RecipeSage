import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { saveFriendship } from "./saveFriendship";

// TODO(old-apps): Remove when v4.1.x apps are no longer in use, newer apps use createFriendshipV2
export const createFriendship = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/users/createFriendship",
      tags: ["users"],
      summary:
        "Create a friendship from the caller to another user, accepting an incoming request if one exists. The caller's friends-only profile items are shared with the new friend. Older apps use this, use createFriendshipV2 instead.",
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
      { sharesFriendsOnlyItems: true },
    ),
  );
