import { Prisma } from "@recipesage/prisma";

export const hangingImageWhere: Prisma.ImageWhereInput = {
  recipeImages: {
    none: {},
  },
  recipeVersionImages: {
    none: {},
  },
  profileImages: {
    none: {},
  },
  discoverRecipeImages: {
    none: {},
  },
};
