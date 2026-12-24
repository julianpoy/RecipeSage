import { profileItemVisibilityV1Schema } from "@recipesage/prisma";
import { z } from "zod";
import { updateMyProfileV2InputSchema } from "./updateMyProfileV2InputSchema";

const profileItemInputSchema =
  updateMyProfileV2InputSchema.shape.profileItems.unwrap().element;

// TODO(old-apps): Remove together with updateMyProfile
export const updateMyProfileInputSchema = updateMyProfileV2InputSchema.extend({
  profileItems: z
    .array(
      profileItemInputSchema.extend({
        visibility: profileItemVisibilityV1Schema,
      }),
    )
    .optional(),
});
