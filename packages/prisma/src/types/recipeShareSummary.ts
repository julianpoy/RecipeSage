import {
  RecipeShareAccessLevel,
  RecipeShareType,
  type Prisma,
} from "../prisma/generated/client";
import { z } from "zod";
import { userPublic, userPublicSchema } from "./userPublic";

export const recipeShareSummary = {
  select: {
    id: true,
    type: true,
    accessLevel: true,
    createdAt: true,
    ownerUser: userPublic,
    recipientUser: userPublic,
    recipe: {
      select: {
        id: true,
        title: true,
        recipeImages: {
          select: {
            image: {
              select: {
                id: true,
                location: true,
              },
            },
          },
          orderBy: {
            order: "asc",
          },
          take: 1,
        },
      },
    },
    label: {
      select: {
        id: true,
        title: true,
      },
    },
  },
} satisfies Prisma.RecipeShareFindFirstArgs;

export type PrismaRecipeShareSummary = Prisma.RecipeShareGetPayload<
  typeof recipeShareSummary
>;

export type RecipeShareSummary = PrismaRecipeShareSummary & {
  isFriendRequestAccepted: boolean;
};

export const recipeShareSummarySchema = z.object({
  id: z.uuid(),
  type: z.enum(RecipeShareType),
  accessLevel: z.enum(RecipeShareAccessLevel),
  createdAt: z.date(),
  isFriendRequestAccepted: z
    .boolean()
    .describe("The recipient only gets access when this is true"),
  ownerUser: userPublicSchema,
  recipientUser: userPublicSchema,
  recipe: z
    .object({
      id: z.uuid(),
      title: z.string(),
      recipeImages: z.array(
        z.object({
          image: z.object({
            id: z.uuid(),
            location: z.string(),
          }),
        }),
      ),
    })
    .nullable(),
  label: z
    .object({
      id: z.uuid(),
      title: z.string(),
    })
    .nullable(),
});

const _checkSchemaSatisfiesType = (
  value: z.infer<typeof recipeShareSummarySchema>,
): RecipeShareSummary => value;
const _checkTypeSatisfiesSchema = (
  value: RecipeShareSummary,
): z.infer<typeof recipeShareSummarySchema> => value;
