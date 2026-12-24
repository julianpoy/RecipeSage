import {
  profileItemTypeSchema,
  profileItemVisibilitySchema,
} from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { saveProfile } from "./saveProfile";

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
            visibility: profileItemVisibilitySchema,
          }),
        )
        .optional(),
      profileImageIds: z.array(z.uuid()).optional(),
    }),
  )
  .output(z.string())
  .mutation(({ input, ctx }) =>
    saveProfile(ctx.session.userId, input, { savesFriendsOnlyItems: false }),
  );
