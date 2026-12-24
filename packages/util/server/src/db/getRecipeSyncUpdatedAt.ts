import type { Recipe } from "@recipesage/prisma";

export const getRecipeSyncUpdatedAt = ({
  updatedAt,
  syncUpdatedAt,
}: Pick<Recipe, "updatedAt" | "syncUpdatedAt">): Date =>
  updatedAt > syncUpdatedAt ? updatedAt : syncUpdatedAt;
