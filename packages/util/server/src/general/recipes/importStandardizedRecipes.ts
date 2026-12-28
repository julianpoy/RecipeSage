import {
  prisma,
  type StandardizedRecipeImportEntryForWeb,
} from "@recipesage/prisma";
import { Prisma } from "@recipesage/prisma";
import pLimit from "p-limit";
import { cleanLabelTitle, stripBlankLines } from "@recipesage/util/shared";
import { userHasCapability } from "../../capabilities";
import { Capabilities } from "@recipesage/util/shared";
import {
  writeImageBuffer,
  writeImageFile,
  writeImageURL,
  ObjectTypes,
} from "../../storage";
import { translate } from "../translate";
import { randomUUID } from "crypto";

export class ImportStandardizedRecipesTooManyRecipesError extends Error {
  constructor(message?: string) {
    super(message);
    this.name = "ImportStandardizedRecipesTooManyRecipesError";
  }
}

export interface StandardizedRecipeImportEntry extends Omit<
  StandardizedRecipeImportEntryForWeb,
  "images"
> {
  images: (string | Buffer)[];
}

const IMPORT_TRANSACTION_TIMEOUT_MS = 120000;
const CONCURRENT_IMAGE_IMPORTS = 2;
export const MAX_IMAGES = 10;
const MAX_IMPORT_LIMIT = 35000; // A reasonable cutoff to make sure we don't kill the server for extremely large imports
const NULL_CHAR = "\u0000";

const removeNullChars = (text: string | null | undefined) =>
  text?.replaceAll(NULL_CHAR, "");

const MIN_RATING = 1;
const MAX_RATING = 5;

const normalizeRating = (rating: number | string | null | undefined) => {
  const parsed =
    typeof rating === "string" ? parseFloat(rating.trim()) : rating;
  if (typeof parsed !== "number" || !Number.isFinite(parsed)) return undefined;

  const rounded = Math.round(parsed);

  return rounded >= MIN_RATING && rounded <= MAX_RATING ? rounded : undefined;
};

/**
 * Centralized place for all recipe import tasks as a standardized format.
 * importTempDirectory is required if reading paths from disk, and represents a bounded parent directory that can be read from. Any access outside of this path will result in an error.
 */
export const importStandardizedRecipes = async (
  userId: string,
  entries: StandardizedRecipeImportEntry[],
  language: string,
  importTempDirectory: string | undefined,
) => {
  const untitledFallback = await translate(
    language,
    "pages.recipeDetails.untitled",
  );

  const highResConversion = await userHasCapability(
    userId,
    Capabilities.HighResImages,
  );

  const canUploadMultipleImages = await userHasCapability(
    userId,
    Capabilities.MultipleImages,
  );

  if (entries.length > MAX_IMPORT_LIMIT) {
    throw new ImportStandardizedRecipesTooManyRecipesError(
      "Too many recipes to import in one batch",
    );
  }

  const limit = pLimit(CONCURRENT_IMAGE_IMPORTS);
  const imagesByRecipeIdx = await Promise.all(
    entries.map(async (entry) => {
      if (!entry.images) return [];

      return await Promise.all(
        entry.images
          .filter((_, idx) => idx === 0 || canUploadMultipleImages)
          .filter((_, idx) => idx < MAX_IMAGES)
          .map((image) =>
            limit(async () => {
              if (typeof image === "object") {
                try {
                  return await writeImageBuffer(
                    ObjectTypes.RECIPE_IMAGE,
                    image,
                    highResConversion,
                  );
                } catch (e) {
                  console.error(e);
                }
              } else if (
                image.startsWith("http:") ||
                image.startsWith("https:")
              ) {
                try {
                  return await writeImageURL(
                    ObjectTypes.RECIPE_IMAGE,
                    image,
                    highResConversion,
                  );
                } catch (e) {
                  console.error(e);
                }
              } else if (
                importTempDirectory // We require the temporary directory path for security
              ) {
                try {
                  return await writeImageFile(
                    ObjectTypes.RECIPE_IMAGE,
                    image,
                    highResConversion,
                    importTempDirectory,
                  );
                } catch (e) {
                  console.error(e);
                }
              }
            }),
          ),
      );
    }),
  );

  return prisma.$transaction(
    async (tx) => {
      const recipeIds = entries.map(() => randomUUID());

      await tx.recipe.createMany({
        data: entries.map((entry, idx) => ({
          id: recipeIds[idx],
          title: (
            removeNullChars(entry.recipe.title) || untitledFallback
          ).slice(0, 254),
          description: removeNullChars(entry.recipe.description) || "",
          yield: removeNullChars(entry.recipe.yield) || "",
          activeTime: removeNullChars(entry.recipe.activeTime) || "",
          totalTime: removeNullChars(entry.recipe.totalTime) || "",
          source: removeNullChars(entry.recipe.source) || "",
          url: removeNullChars(entry.recipe.url) || "",
          notes: removeNullChars(entry.recipe.notes) || "",
          ingredients: stripBlankLines(
            removeNullChars(entry.recipe.ingredients) || "",
          ),
          instructions: stripBlankLines(
            removeNullChars(entry.recipe.instructions) || "",
          ),
          nutritionServingSize: removeNullChars(
            entry.recipe.nutritionServingSize,
          ),
          nutritionCalories: entry.recipe.nutritionCalories ?? undefined,
          nutritionTotalFat: entry.recipe.nutritionTotalFat ?? undefined,
          nutritionSaturatedFat:
            entry.recipe.nutritionSaturatedFat ?? undefined,
          nutritionTransFat: entry.recipe.nutritionTransFat ?? undefined,
          nutritionPolyunsaturatedFat:
            entry.recipe.nutritionPolyunsaturatedFat ?? undefined,
          nutritionMonounsaturatedFat:
            entry.recipe.nutritionMonounsaturatedFat ?? undefined,
          nutritionCholesterol: entry.recipe.nutritionCholesterol ?? undefined,
          nutritionSodium: entry.recipe.nutritionSodium ?? undefined,
          nutritionTotalCarbs: entry.recipe.nutritionTotalCarbs ?? undefined,
          nutritionDietaryFiber:
            entry.recipe.nutritionDietaryFiber ?? undefined,
          nutritionTotalSugars: entry.recipe.nutritionTotalSugars ?? undefined,
          nutritionAddedSugars: entry.recipe.nutritionAddedSugars ?? undefined,
          nutritionProtein: entry.recipe.nutritionProtein ?? undefined,
          nutritionVitaminD: entry.recipe.nutritionVitaminD ?? undefined,
          nutritionCalcium: entry.recipe.nutritionCalcium ?? undefined,
          nutritionIron: entry.recipe.nutritionIron ?? undefined,
          nutritionPotassium: entry.recipe.nutritionPotassium ?? undefined,
          nutritionOtherDetails: removeNullChars(
            entry.recipe.nutritionOtherDetails,
          ),
          folder: ["inbox", "main"].includes(entry.recipe.folder || "")
            ? entry.recipe.folder || ""
            : "main",
          userId,
        })),
      });

      await tx.recipePersonalDetails.createMany({
        data: entries.flatMap((entry, idx) => {
          const rating = normalizeRating(entry.recipe.rating);
          const { lastMadeAt } = entry.recipe;
          if (!rating && !lastMadeAt) return [];

          return {
            userId,
            recipeId: recipeIds[idx],
            rating,
            lastMadeAt: lastMadeAt ? new Date(lastMadeAt) : undefined,
          };
        }),
      });

      const recipeIdsByLabelTitle = new Map<string, string[]>();

      entries.forEach((entry, idx) => {
        const recipeId = recipeIds[idx];
        entry.labels.forEach((rawLabelTitle) => {
          const labelTitle = cleanLabelTitle(
            removeNullChars(rawLabelTitle) || "",
          );
          if (!labelTitle) return;

          const existing = recipeIdsByLabelTitle.get(labelTitle);
          if (existing) existing.push(recipeId);
          else recipeIdsByLabelTitle.set(labelTitle, [recipeId]);
        });
      });

      const labelTitles = [...recipeIdsByLabelTitle.keys()];

      if (labelTitles.length) {
        await tx.label.createMany({
          data: labelTitles.map((title) => ({
            userId,
            title,
          })),
          skipDuplicates: true,
        });

        const labels = await tx.label.findMany({
          where: {
            userId,
            title: {
              in: labelTitles,
            },
          },
          select: {
            id: true,
            title: true,
          },
        });

        const labelIdByTitle = new Map(
          labels.map((label) => [label.title, label.id]),
        );

        await tx.recipeLabel.createMany({
          data: [...recipeIdsByLabelTitle].flatMap(
            ([labelTitle, labelRecipeIds]) => {
              const labelId = labelIdByTitle.get(labelTitle);
              if (!labelId) {
                throw new Error(
                  "Could not resolve an imported label to a label id",
                );
              }

              return labelRecipeIds.map((recipeId) => ({
                labelId,
                recipeId,
              }));
            },
          ),
          skipDuplicates: true,
        });
      }

      const pendingImages = imagesByRecipeIdx
        .map((images, recipeIdx) =>
          images
            .filter((image) => !!image)
            .map((image, imageIdx) => ({
              id: randomUUID(),
              image,
              recipeId: recipeIds[recipeIdx],
              order: imageIdx,
            })),
        )
        .flat()
        .filter((e) => e);

      await tx.image.createMany({
        data: pendingImages.map((p) => ({
          id: p.id,
          userId,
          location: p.image.location,
          key: p.image.key,
          json: p.image as unknown as Prisma.JsonObject,
        })),
      });

      await tx.recipeImage.createMany({
        data: pendingImages.map((p) => ({
          recipeId: p.recipeId,
          imageId: p.id,
          order: p.order,
        })),
      });

      return recipeIds;
    },
    {
      timeout: IMPORT_TRANSACTION_TIMEOUT_MS,
    },
  );
};
