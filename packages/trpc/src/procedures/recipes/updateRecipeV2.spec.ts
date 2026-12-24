import { prisma } from "@recipesage/prisma";
import {
  createLegacyRecipe,
  legacyRecipeDate,
  shareWithFriend,
  test,
} from "../../testutils";

describe("updateRecipeV2", () => {
  describe("success", () => {
    test("changes personal details without expected values", async ({
      trpc,
      user,
    }) => {
      const recipe = await createLegacyRecipe(user.id);

      await trpc.recipes.updateRecipeV2({
        id: recipe.id,
        rating: 2,
        lastMadeAt: "2026-05-05",
        labelIds: [],
      });

      expect(await trpc.recipes.getRecipe({ id: recipe.id })).toMatchObject({
        rating: 2,
        lastMadeAt: "2026-05-05",
      });
    });
  });

  describe("error", () => {
    test("throws when the content is changed without expected values", async ({
      trpc,
      user,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      const linkedRecipe = await createLegacyRecipe(user.id);

      await expect(
        trpc.recipes.updateRecipeV2({ id: recipe.id, title: "Changed" }),
      ).rejects.toThrow("expectedUpdatedAt is required");
      await expect(
        trpc.recipes.updateRecipeV2({
          id: recipe.id,
          linkedRecipeIds: [linkedRecipe.id],
          expectedUpdatedAt: legacyRecipeDate.toISOString(),
        }),
      ).rejects.toThrow("expectedLinkedRecipeIds is required");
      expect(
        await prisma.recipe.findUniqueOrThrow({ where: { id: recipe.id } }),
      ).toMatchObject({ title: recipe.title });
    });
  });
});

describe("updateRecipe in older apps", () => {
  test("keeps a friend's edit when the owner marks the recipe as made today", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    const recipe = await createLegacyRecipe(user.id);
    const markAsMadeToday = (title: string) =>
      trpc.recipes.updateRecipe({
        id: recipe.id,
        title,
        ingredients: recipe.ingredients,
        folder: "main",
        lastMadeAt: "2026-05-05",
      });

    await markAsMadeToday("Changed by the owner");
    expect(await trpc.recipes.getRecipe({ id: recipe.id })).toMatchObject({
      title: "Changed by the owner",
      lastMadeAt: "2026-05-05",
    });

    await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user2.id,
      canEdit: true,
    });
    await trpc2.recipes.updateRecipe({
      id: recipe.id,
      title: "Changed by a friend",
      lastMadeAt: "2026-06-06",
      linkedRecipeIds: [],
    });
    await markAsMadeToday("Changed by the owner");

    expect(await trpc.recipes.getRecipe({ id: recipe.id })).toMatchObject({
      title: "Changed by a friend",
      lastMadeAt: "2026-05-05",
    });
    expect(await trpc2.recipes.getRecipe({ id: recipe.id })).toMatchObject({
      lastMadeAt: "2026-06-06",
    });
  });
});
