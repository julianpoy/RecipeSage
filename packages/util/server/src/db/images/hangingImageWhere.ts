import { Prisma } from "@recipesage/prisma";
import { exampleRecipeDefinitions } from "../../general/recipes/exampleRecipeDefinitions";

const exampleRecipeImageIds = exampleRecipeDefinitions.flatMap((definition) =>
  definition.images.map((image) => image.id),
);

export const hangingImageWhere: Prisma.ImageWhereInput = {
  NOT: {
    id: {
      in: exampleRecipeImageIds,
    },
  },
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
