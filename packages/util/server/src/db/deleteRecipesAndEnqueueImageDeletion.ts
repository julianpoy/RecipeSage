import { Prisma, PrismaTransactionClient } from "@recipesage/prisma";
import { detachRecipesFromItems } from "./detachRecipesFromItems";
import { enqueueImageDeletionByOwner } from "./enqueueImageDeletionByOwner";
import { lockRecipes } from "./lockRecipes";
import { markRecipesForResync } from "./markRecipesForResync";

export const deleteRecipesAndEnqueueImageDeletion = async (
  userId: string,
  where: Prisma.RecipeWhereInput,
  tx: PrismaTransactionClient,
) => {
  const userRecipesWhere = {
    ...where,
    userId,
  };

  const linkingRecipesWhere = {
    recipeLinks: {
      some: {
        linkedRecipe: userRecipesWhere,
      },
    },
  };
  await lockRecipes(
    {
      OR: [userRecipesWhere, linkingRecipesWhere],
    },
    tx,
  );

  const recipeImages = await tx.recipeImage.findMany({
    where: {
      recipe: userRecipesWhere,
    },
    select: {
      imageId: true,
    },
  });

  await markRecipesForResync(linkingRecipesWhere, tx);

  const recipeVersionImages = await tx.recipeVersionImage.findMany({
    where: {
      recipeVersion: {
        recipe: userRecipesWhere,
      },
    },
    select: {
      imageId: true,
    },
    distinct: ["imageId"],
  });

  await detachRecipesFromItems(userRecipesWhere, tx);

  await tx.recipe.deleteMany({
    where: userRecipesWhere,
  });

  await enqueueImageDeletionByOwner(
    [...recipeImages, ...recipeVersionImages].map((image) => image.imageId),
    tx,
  );
};
