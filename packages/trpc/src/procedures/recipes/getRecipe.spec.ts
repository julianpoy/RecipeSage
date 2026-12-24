import { prisma } from "@recipesage/prisma";
import {
  labelFactory,
  profileItemFactory,
  recipeFactory,
} from "@recipesage/util/server/general";
import {
  anonymousTrpc,
  createFriendship,
  enableProfileForUser,
  linkRecipesBothWays,
  shareWithFriend,
  test,
} from "../../testutils";

const createRecipeWithPersonalData = async (userId: string) => {
  const label = await prisma.label.create({ data: labelFactory(userId) });
  return prisma.recipe.create({
    data: {
      ...recipeFactory(userId),
      rating: 5,
      lastMadeAt: new Date("2026-03-01"),
      recipeLabels: { create: { labelId: label.id } },
    },
  });
};

const NO_PERSONAL_DATA = { rating: null, lastMadeAt: null, recipeLabels: [] };

describe("getRecipe", () => {
  describe("success", () => {
    test("returns a recipe owned by the calling user", async ({
      trpc,
      user,
    }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
        },
      });

      const response = await trpc.recipes.getRecipe({
        id: recipe.id,
      });
      expect(response.id).toEqual(recipe.id);
    });
  });

  describe("personal data of the owner", () => {
    test("is not shown to visitors, strangers and friends without a share", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const recipe = await createRecipeWithPersonalData(user.id);
      const input = { id: recipe.id };

      expect(await anonymousTrpc.recipes.getRecipe(input)).toMatchObject(
        NO_PERSONAL_DATA,
      );
      expect(await trpc2.recipes.getRecipe(input)).toMatchObject(
        NO_PERSONAL_DATA,
      );
      await createFriendship(user.id, user2.id);
      expect(await trpc2.recipes.getRecipe(input)).toMatchObject({
        ...NO_PERSONAL_DATA,
        accessLevel: "none",
      });
      expect(await trpc.recipes.getRecipe(input)).toMatchObject({
        rating: 5,
        lastMadeAt: "2026-03-01",
        accessLevel: "owner",
      });
    });

    test("is shown for a recipe on the public profile while the profile is turned on", async ({
      trpc2,
      user,
    }) => {
      const recipe = await createRecipeWithPersonalData(user.id);
      const privateRecipe = await createRecipeWithPersonalData(user.id);
      await prisma.profileItem.create({
        data: {
          ...profileItemFactory({
            userId: user.id,
            type: "recipe",
            visibility: "public",
          }),
          recipeId: recipe.id,
        },
      });

      expect(await trpc2.recipes.getRecipe({ id: recipe.id })).toMatchObject(
        NO_PERSONAL_DATA,
      );

      await enableProfileForUser(user.id);
      for (const caller of [trpc2, anonymousTrpc]) {
        const visible = await caller.recipes.getRecipe({ id: recipe.id });
        expect(visible.rating).toEqual(5);
        expect(visible.recipeLabels).toHaveLength(1);
        expect(
          await caller.recipes.getRecipe({ id: privateRecipe.id }),
        ).toMatchObject(NO_PERSONAL_DATA);
      }
    });

    test("is not shown for linked recipes", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const recipe = await createRecipeWithPersonalData(user.id);
      const linkedRecipe = await createRecipeWithPersonalData(user.id);
      await linkRecipesBothWays(recipe.id, linkedRecipe.id);
      await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
        recipeId: recipe.id,
      });

      const forFriend = await trpc2.recipes.getRecipe({ id: recipe.id });
      const forOwner = await trpc.recipes.getRecipe({ id: recipe.id });

      expect(forFriend.recipeLinks[0].linkedRecipe).toMatchObject({
        title: linkedRecipe.title,
        ...NO_PERSONAL_DATA,
      });
      expect(forOwner.recipeLinks[0].linkedRecipe.rating).toEqual(5);
    });
  });

  describe("error", () => {
    test("throws when the recipe does not exist", async ({ trpc }) => {
      await expect(
        trpc.recipes.getRecipe({
          id: "00000000-0c70-4718-aacc-05add19096b5",
        }),
      ).rejects.toThrow("Recipe not found");
    });
  });
});
