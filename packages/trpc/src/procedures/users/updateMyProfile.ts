import {
  profileItemTypeSchema,
  profileItemVisibilityV1Schema,
} from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { saveProfile } from "./saveProfile";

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
  .input(
    z.object({
      name: z.string().min(1).max(254).optional(),
      handle: z.string().min(1).max(255).optional(),
      enableProfile: z.boolean().optional(),
      profileItems: z
        .array(
          z.object({
            title: z.string(),
            type: profileItemTypeSchema,
            recipeId: z.uuid().nullable().optional(),
            labelId: z.uuid().nullable().optional(),
            visibility: profileItemVisibilityV1Schema,
          }),
        )
        .optional(),
      profileImageIds: z.array(z.uuid()).optional(),
    }),
  )
  .output(z.string())
  .mutation(({ input, ctx }) =>
    saveProfile(ctx.session.userId, input, { savesFriendsOnlyItems: true }),
  );
