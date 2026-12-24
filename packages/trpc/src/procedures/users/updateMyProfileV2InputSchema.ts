import {
  profileItemTypeSchema,
  profileItemVisibilitySchema,
} from "@recipesage/prisma";
import { z } from "zod";

export const updateMyProfileV2InputSchema = z.object({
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
});
