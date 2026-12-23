import { Prisma } from "@recipesage/prisma";

export const recipeVersionAccessWhere = (userId: string) =>
  ({
    userId,
  }) satisfies Prisma.RecipeWhereInput;
