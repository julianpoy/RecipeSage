import { z } from "zod";
import { updateRecipeInputSchema } from "./updateRecipeInputSchema";

export const updateRecipeV2InputSchema = updateRecipeInputSchema.extend({
  expectedUpdatedAt: z.iso
    .datetime()
    .optional()
    .describe(
      "The updatedAt of the recipe when it was loaded for editing. The update is rejected with a conflict if the recipe content was changed since then.",
    ),
  expectedLinkedRecipeIds: z
    .array(z.uuid())
    .optional()
    .describe(
      "The linked recipes when the recipe was loaded for editing. Changing linkedRecipeIds is rejected with a conflict if they were changed since then.",
    ),
});
