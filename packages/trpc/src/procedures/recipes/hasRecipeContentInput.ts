const NON_CONTENT_KEYS = new Set([
  "id",
  "rating",
  "lastMadeAt",
  "labelIds",
  "folder",
  "expectedUpdatedAt",
  "expectedLinkedRecipeIds",
]);

export const hasRecipeContentInput = (input: object): boolean =>
  Object.entries(input).some(
    ([key, value]) => !NON_CONTENT_KEYS.has(key) && value !== undefined,
  );
