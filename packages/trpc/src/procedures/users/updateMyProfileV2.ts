import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { saveProfile } from "./saveProfile";
import { updateMyProfileV2InputSchema } from "./updateMyProfileV2InputSchema";

export const updateMyProfileV2 = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/users/updateMyProfileV2",
      tags: ["users"],
      summary:
        "Update the caller's public profile, showcased items, and profile images",
      protect: true,
    },
  })
  .input(updateMyProfileV2InputSchema)
  .output(z.string())
  .mutation(({ input, ctx }) =>
    saveProfile(ctx.session.userId, input, { savesFriendsOnlyItems: false }),
  );
