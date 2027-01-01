import type { Prisma } from "@recipesage/prisma";
import {
  recipeSummary,
  type RecipeSummary,
  recipeSummaryLite,
  type RecipeSummaryLite,
} from "@recipesage/prisma";
import { convertPrismaDateToDatestampNullable } from "../dates/convertPrismaDateToDatestamp";
import { getRecipeAccessLevelsById } from "../../db/recipeShares/getRecipeAccessLevelsById";
import { applyPersonalRecipeDetails } from "./applyPersonalRecipeDetails";
import { sanitizeRemoveHtmlFromString } from "../sanitizeRemoveHtmlFromString";

type PrismaRecipeSummary = Prisma.RecipeGetPayload<typeof recipeSummary>;
type PrismaRecipeSummaryLite = Prisma.RecipeGetPayload<
  typeof recipeSummaryLite
>;

export const convertPrismaRecipeSummariesToRecipeSummaries = async (
  recipes: PrismaRecipeSummary[],
  viewerUserId: string | undefined,
): Promise<RecipeSummary[]> => {
  const accessLevelsById = viewerUserId
    ? await getRecipeAccessLevelsById(
        viewerUserId,
        recipes.map((recipe) => recipe.id),
      )
    : undefined;

  return recipes.map((recipe) => {
    const converted = convertPrismaDateToDatestampNullable(
      applyPersonalRecipeDetails(recipe, viewerUserId),
      "lastMadeAt",
    );
    return {
      ...converted,
      accessLevel: accessLevelsById?.get(recipe.id) ?? "PUBLIC",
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
  });
};

export const convertPrismaRecipeSummaryToRecipeSummary = async (
  recipe: PrismaRecipeSummary,
  viewerUserId: string | undefined,
): Promise<RecipeSummary> => {
  const [converted] = await convertPrismaRecipeSummariesToRecipeSummaries(
    [recipe],
    viewerUserId,
  );
  return converted;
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
