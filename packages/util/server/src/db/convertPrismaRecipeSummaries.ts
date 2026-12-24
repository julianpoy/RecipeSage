import type { Prisma } from "@recipesage/prisma";
import {
  recipeSummary,
  type RecipeSummary,
  recipeSummaryLite,
  type RecipeSummaryLite,
} from "@recipesage/prisma";
import { convertPrismaDateToDatestampNullable } from "./convertPrismaDateToDatestamp";
import { applyPersonalRecipeDetails } from "./applyPersonalRecipeDetails";
import { getRecipeSyncUpdatedAt } from "./getRecipeSyncUpdatedAt";
import { sanitizeRemoveHtmlFromString } from "../general/sanitizeRemoveHtmlFromString";

type PrismaRecipeSummary = Prisma.RecipeGetPayload<typeof recipeSummary>;
type PrismaRecipeSummaryLite = Prisma.RecipeGetPayload<
  typeof recipeSummaryLite
>;

export const convertPrismaRecipeSummaryToRecipeSummary = (
  recipe: PrismaRecipeSummary,
  viewerUserId: string | undefined,
): RecipeSummary => {
  const converted = convertPrismaDateToDatestampNullable(
    applyPersonalRecipeDetails(recipe, viewerUserId),
    "lastMadeAt",
  );
  return {
    ...converted,
    syncUpdatedAt: getRecipeSyncUpdatedAt(converted),
    recipeLinks: converted.recipeLinks.map((recipeLink) => ({
      ...recipeLink,
      linkedRecipe: applyPersonalRecipeDetails(
        recipeLink.linkedRecipe,
        viewerUserId,
      ),
    })),
    notes: sanitizeRemoveHtmlFromString(converted.notes),
    ingredients: sanitizeRemoveHtmlFromString(converted.ingredients),
    instructions: sanitizeRemoveHtmlFromString(converted.instructions),
  };
};

export const convertPrismaRecipeSummariesToRecipeSummaries = (
  recipes: PrismaRecipeSummary[],
  viewerUserId: string | undefined,
): RecipeSummary[] => {
  return recipes.map((recipe) =>
    convertPrismaRecipeSummaryToRecipeSummary(recipe, viewerUserId),
  );
};

export const convertPrismaRecipeSummaryLiteToRecipeSummaryLite = (
  recipe: PrismaRecipeSummaryLite,
  viewerUserId: string | undefined,
): RecipeSummaryLite => {
  return convertPrismaDateToDatestampNullable(
    applyPersonalRecipeDetails(recipe, viewerUserId),
    "lastMadeAt",
  );
};

export const convertPrismaRecipeSummaryLitesToRecipeSummaryLites = (
  recipes: PrismaRecipeSummaryLite[],
  viewerUserId: string | undefined,
): RecipeSummaryLite[] => {
  return recipes.map((recipe) =>
    convertPrismaRecipeSummaryLiteToRecipeSummaryLite(recipe, viewerUserId),
  );
};
