import { RecipeVersionSection, type Prisma } from "../prisma/generated/client";
import { z } from "zod";
import { userPublic, userPublicSchema } from "./userPublic";

export const recipeVersionSummaryLite = {
  select: {
    id: true,
    replacedAt: true,
    changedSections: true,
    changedByUser: userPublic,
  },
} satisfies Prisma.RecipeVersionFindFirstArgs;

export type RecipeVersionSummaryLite = Prisma.RecipeVersionGetPayload<
  typeof recipeVersionSummaryLite
>;

export const recipeVersionSummaryLiteSchema = z.object({
  id: z.uuid(),
  replacedAt: z.date(),
  changedSections: z.array(z.enum(RecipeVersionSection)),
  changedByUser: userPublicSchema.nullable(),
});

const _checkSchemaSatisfiesType = {} as z.infer<
  typeof recipeVersionSummaryLiteSchema
> satisfies RecipeVersionSummaryLite;
const _checkTypeSatisfiesSchema =
  {} as RecipeVersionSummaryLite satisfies z.infer<
    typeof recipeVersionSummaryLiteSchema
  >;
