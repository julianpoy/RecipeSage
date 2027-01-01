import { decodeBasicHtmlEntities } from "@recipesage/util/shared";
import { sanitizeRemoveHtmlFromString } from "../sanitizeRemoveHtmlFromString";
import type { RecipeVersionContent } from "./getChangedRecipeSections";
import type { RecipeWithImageIds } from "../../db/recipes/getRecipeWithImageIds";

type FieldValue = string | number | null;

const isSameValue = (before: FieldValue, after: FieldValue) => {
  if ((before ?? "") === (after ?? "")) return true;
  if (typeof before !== "string") return false;

  const sanitized = sanitizeRemoveHtmlFromString(before);
  return after === sanitized || after === decodeBasicHtmlEntities(sanitized);
};

const hasChangedField = <T extends Record<string, FieldValue>>(
  before: T,
  changes: Partial<T>,
) => {
  for (const field in changes) {
    const after = changes[field];
    if (after !== undefined && !isSameValue(before[field], after)) return true;
  }
  return false;
};

export const hasRecipeContentChanged = (
  before: RecipeWithImageIds,
  changes: Partial<RecipeVersionContent>,
  imageIds?: string[],
): boolean => {
  if (hasChangedField<RecipeVersionContent>(before, changes)) return true;
  if (!imageIds) return false;

  return (
    imageIds.length !== before.imageIds.length ||
    imageIds.some((imageId, idx) => imageId !== before.imageIds[idx])
  );
};
