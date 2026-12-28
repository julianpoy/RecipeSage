import { prisma } from "@recipesage/prisma";
import { recipeFactory } from "@recipesage/util/server/general";
import { shareWithFriend, test } from "../../testutils";

describe("getRecipesByIds", () => {
  test("returns own and shared recipes with the caller's access level", async ({
    trpc,
    user,
    user2,
  }) => {
    const [own, shared, unshared] = await prisma.recipe.createManyAndReturn({
      data: [user.id, user2.id, user2.id].map(recipeFactory),
    });
    await shareWithFriend({
      ownerUserId: user2.id,
      recipientUserId: user.id,
      recipeId: shared.id,
      accessLevel: "EDITOR",
    });

    const recipes = await trpc.recipes.getRecipesByIds({
      ids: [own.id, shared.id, unshared.id],
    });

    expect(
      new Map(recipes.map(({ id, accessLevel }) => [id, accessLevel])),
    ).toEqual(
      new Map([
        [own.id, "OWNER"],
        [shared.id, "EDITOR"],
      ]),
    );
  });

  test("returns nothing for an empty list", async ({ trpc, user }) => {
    await prisma.recipe.create({ data: recipeFactory(user.id) });

    expect(await trpc.recipes.getRecipesByIds({ ids: [] })).toEqual([]);
  });
});
