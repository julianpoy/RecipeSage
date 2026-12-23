import { RecipeVersionSection, type Recipe } from "@recipesage/prisma";
import { sanitizeRemoveHtmlToPlainText } from "../general/sanitizeRemoveHtmlToPlainText";

export type RecipeVersionContent = Omit<
  Recipe,
  | "id"
  | "userId"
  | "fromUserId"
  | "folder"
  | "rating"
  | "lastMadeAt"
  | "createdAt"
  | "updatedAt"
  | "syncUpdatedAt"
  | "indexedAt"
>;

type ContentWithImageIds = RecipeVersionContent & {
  imageIds: string[];
};

const FIELDS_COMPARED_EXACTLY = {
  title: RecipeVersionSection.TITLE,
  description: RecipeVersionSection.DESCRIPTION,
  yield: RecipeVersionSection.YIELD,
  activeTime: RecipeVersionSection.ACTIVE_TIME,
  totalTime: RecipeVersionSection.TOTAL_TIME,
  source: RecipeVersionSection.SOURCE,
  url: RecipeVersionSection.URL,
  nutritionServingSize: RecipeVersionSection.NUTRITION,
  nutritionCalories: RecipeVersionSection.NUTRITION,
  nutritionTotalFat: RecipeVersionSection.NUTRITION,
  nutritionSaturatedFat: RecipeVersionSection.NUTRITION,
  nutritionTransFat: RecipeVersionSection.NUTRITION,
  nutritionPolyunsaturatedFat: RecipeVersionSection.NUTRITION,
  nutritionMonounsaturatedFat: RecipeVersionSection.NUTRITION,
  nutritionCholesterol: RecipeVersionSection.NUTRITION,
  nutritionSodium: RecipeVersionSection.NUTRITION,
  nutritionTotalCarbs: RecipeVersionSection.NUTRITION,
  nutritionDietaryFiber: RecipeVersionSection.NUTRITION,
  nutritionTotalSugars: RecipeVersionSection.NUTRITION,
  nutritionAddedSugars: RecipeVersionSection.NUTRITION,
  nutritionProtein: RecipeVersionSection.NUTRITION,
  nutritionVitaminD: RecipeVersionSection.NUTRITION,
  nutritionCalcium: RecipeVersionSection.NUTRITION,
  nutritionIron: RecipeVersionSection.NUTRITION,
  nutritionPotassium: RecipeVersionSection.NUTRITION,
  nutritionOtherDetails: RecipeVersionSection.NUTRITION,
};

const FIELDS_COMPARED_AS_PLAIN_TEXT = {
  ingredients: RecipeVersionSection.INGREDIENTS,
  instructions: RecipeVersionSection.INSTRUCTIONS,
  notes: RecipeVersionSection.NOTES,
};

const _checkEveryFieldIsCompared = {
  ...FIELDS_COMPARED_EXACTLY,
  ...FIELDS_COMPARED_AS_PLAIN_TEXT,
} satisfies Record<keyof RecipeVersionContent, RecipeVersionSection>;

const getSectionsOfChangedFields = <
  T extends Record<string, RecipeVersionSection>,
>(
  sectionByField: T,
  isFieldChanged: (field: Extract<keyof T, string>) => boolean,
) => {
  const sections: RecipeVersionSection[] = [];
  for (const field in sectionByField) {
    if (isFieldChanged(field)) sections.push(sectionByField[field]);
  }
  return sections;
};

const isPlainTextEqual = (a: string, b: string) =>
  a === b ||
  sanitizeRemoveHtmlToPlainText(a) === sanitizeRemoveHtmlToPlainText(b);

export const getChangedRecipeSections = (
  before: ContentWithImageIds,
  after: ContentWithImageIds,
): RecipeVersionSection[] => {
  const changedSections = new Set([
    ...getSectionsOfChangedFields(
      FIELDS_COMPARED_EXACTLY,
      (field) => (before[field] ?? "") !== (after[field] ?? ""),
    ),
    ...getSectionsOfChangedFields(
      FIELDS_COMPARED_AS_PLAIN_TEXT,
      (field) => !isPlainTextEqual(before[field], after[field]),
    ),
  ]);

  const imagesChanged =
    before.imageIds.length !== after.imageIds.length ||
    before.imageIds.some((imageId, idx) => imageId !== after.imageIds[idx]);
  if (imagesChanged) changedSections.add(RecipeVersionSection.IMAGES);

  return Object.values(RecipeVersionSection).filter((section) =>
    changedSections.has(section),
  );
};
