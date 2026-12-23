import { Prisma, PrismaTransactionClient } from "@recipesage/prisma";
import { detachRecipesFromOtherUsersItems } from "./detachRecipesFromOtherUsersItems";
import { enqueueImageDeletionByOwner } from "./enqueueImageDeletionByOwner";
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

  const recipeImages = await tx.recipeImage.findMany({
    where: {
      recipe: userRecipesWhere,
    },
    select: {
      imageId: true,
    },
  });

  await markRecipesForResync(
    {
      recipeLinks: {
        some: {
          linkedRecipe: userRecipesWhere,
        },
      },
    },
    tx,
  );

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

  await detachRecipesFromOtherUsersItems(userId, where, tx);

  await tx.recipe.deleteMany({
    where: userRecipesWhere,
  });

  await enqueueImageDeletionByOwner(
    [...recipeImages, ...recipeVersionImages].map((image) => image.imageId),
    tx,
  );
};
