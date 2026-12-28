import { prisma } from "@recipesage/prisma";
import { recipeFactory } from "@recipesage/util/server/general";
import { test } from "../../testutils";

describe("getSimilarRecipes", () => {
  test("returns the caller's other recipes with a similar title and the caller's rating", async ({
    trpc,
    user,
    user2,
  }) => {
    const createRecipe = (userId: string, title: string) =>
      prisma.recipe.create({
        data: {
          ...recipeFactory(userId),
          title,
          recipePersonalDetails: {
            create: [
              { userId: user.id, rating: 4 },
              { userId: user2.id, rating: 1 },
            ],
          },
        },
      });
    const recipe = await createRecipe(user.id, "Tomato soup");
    const similar = await createRecipe(user.id, "Tomato soup (1)");
    await createRecipe(user.id, "Pancakes");
    await createRecipe(user2.id, "Tomato soup");

    const response = await trpc.recipes.getSimilarRecipes({
      recipeIds: [recipe.id],
    });

    expect(response).toMatchObject([{ id: similar.id, rating: 4 }]);
  });
});
