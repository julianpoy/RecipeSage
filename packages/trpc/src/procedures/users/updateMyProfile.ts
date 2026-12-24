import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { saveProfile } from "./saveProfile";
import { updateMyProfileInputSchema } from "./updateMyProfileInputSchema";

// TODO(old-apps): Remove when v4.1.x apps are no longer in use, newer apps use updateMyProfileV2
export const updateMyProfile = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/users/updateMyProfile",
      tags: ["users"],
      summary:
        "Update the caller's profile. Friends-only items are shared with the caller's current friends, who can view them. Older apps use this, use updateMyProfileV2 instead.",
      protect: true,
    },
  })
  .input(updateMyProfileInputSchema)
  .output(z.string())
  .mutation(({ input, ctx }) =>
    saveProfile(ctx.session.userId, input, { savesFriendsOnlyItems: true }),
  );
