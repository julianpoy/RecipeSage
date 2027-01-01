import { prisma } from "@recipesage/prisma";
import { labelFactory, recipeFactory } from "@recipesage/util/server/general";
import {
  createActiveSubscription,
  createLegacyRecipe,
  legacyRecipeDate,
  shareWithFriend,
  test,
} from "../../testutils";

describe("editing shared recipes", () => {
  test("lets an editor change the content without changing the owner's data", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    const ownerLabel = await prisma.label.create({
      data: labelFactory(user.id),
    });
    const recipe = await createLegacyRecipe(user.id, [ownerLabel.id]);
    await trpc.recipes.updateRecipe({ id: recipe.id, rating: 5 });
    await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user2.id,
      accessLevel: "EDITOR",
    });
    const editorLabel = await prisma.label.create({
      data: labelFactory(user2.id),
    });

    await trpc2.recipes.updateRecipe({
      id: recipe.id,
      title: "Changed by a friend",
      rating: 1,
      lastMadeAt: "2026-05-05",
      labelIds: [editorLabel.id],
    });

    const updated = await prisma.recipe.findUniqueOrThrow({
      where: { id: recipe.id },
      include: { recipeLabels: true },
    });
    expect(updated.userId).toEqual(user.id);
    expect(updated.title).toEqual("Changed by a friend");
    expect(updated.updatedAt).not.toEqual(legacyRecipeDate);
    expect(updated.recipeLabels.map((el) => el.labelId).sort()).toEqual(
      [ownerLabel.id, editorLabel.id].sort(),
    );

    expect(await trpc.recipes.getRecipe({ id: recipe.id })).toMatchObject({
      rating: 5,
      lastMadeAt: null,
    });
    const forEditor = await trpc2.recipes.getRecipe({ id: recipe.id });
    expect(forEditor.rating).toEqual(1);
    expect(forEditor.lastMadeAt).toEqual("2026-05-05");
  });

  test("does not let a viewer change the content or an editor move or delete the recipe", async ({
    trpc2,
    user,
    user2,
  }) => {
    const recipe = await prisma.recipe.create({
      data: recipeFactory(user.id),
    });
    const recipeShare = await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user2.id,
    });

    await expect(
      trpc2.recipes.updateRecipe({ id: recipe.id, title: "No" }),
    ).rejects.toThrow("You can only view this recipe");
    await expect(
      trpc2.recipes.getRecipeVersions({ recipeId: recipe.id }),
    ).rejects.toThrow("You can only see past versions");

    await prisma.recipeShare.update({
      where: { id: recipeShare.id },
      data: { accessLevel: "EDITOR" },
    });

    await expect(
      trpc2.recipes.updateRecipe({ id: recipe.id, folder: "inbox" }),
    ).rejects.toThrow("Only the owner of a recipe can move it");
    await expect(trpc2.recipes.deleteRecipe({ id: recipe.id })).rejects.toThrow(
      "Only the owner of a recipe can delete it",
    );
  });

  test("lets an editor see and restore a version that names who made the change", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    await createActiveSubscription(user.id);
    const recipe = await prisma.recipe.create({
      data: recipeFactory(user.id),
    });
    await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user2.id,
      recipeId: recipe.id,
      accessLevel: "EDITOR",
    });
    await trpc2.recipes.updateRecipe({ id: recipe.id, title: "Oops" });

    const [version] = await trpc.recipes.getRecipeVersions({
      recipeId: recipe.id,
    });
    expect(version.changedByUser?.id).toEqual(user2.id);

    await trpc2.recipes.restoreRecipeVersion({ id: version.id });

    const restored = await prisma.recipe.findUniqueOrThrow({
      where: { id: recipe.id },
    });
    expect(restored.title).toEqual(recipe.title);
    expect(restored.userId).toEqual(user.id);
  });
});
