import { prisma } from "@recipesage/prisma";
import { recipeFactory } from "@recipesage/util/server/general";
import {
  test,
  createLegacyRecipe,
  createLabelWithCleanTitle,
  createLabelGroupForUser,
  getRecipeIdsWithChangedSyncUpdatedAt,
  expectLegacyUpdatedAt,
} from "../../testutils";

describe("upsertLabel", () => {
  test("attaches the label to the caller's own recipes", async ({
    user,
    trpc,
  }) => {
    const recipe = await prisma.recipe.create({
      data: { ...recipeFactory(user.id), title: "Mine" },
    });

    await trpc.labels.upsertLabel({
      title: "dinner",
      labelGroupId: null,
      addToRecipeIds: [recipe.id],
    });

    const attached = await prisma.recipeLabel.findMany({
      where: { recipeId: recipe.id },
      select: { label: { select: { title: true, userId: true } } },
    });
    expect(attached).toEqual([{ label: { title: "dinner", userId: user.id } }]);
  });

  test("refuses to attach a label to another user's recipe", async ({
    user2,
    trpc,
  }) => {
    const theirs = await prisma.recipe.create({
      data: { ...recipeFactory(user2.id), title: "Theirs" },
    });

    await expect(
      trpc.labels.upsertLabel({
        title: "dinner",
        labelGroupId: null,
        addToRecipeIds: [theirs.id],
      }),
    ).rejects.toThrow();

    const attached = await prisma.recipeLabel.findMany({
      where: { recipeId: theirs.id },
    });
    expect(attached).toEqual([]);
  });

  test("attaches nothing when only some of the recipes are the caller's", async ({
    user,
    user2,
    trpc,
  }) => {
    const mine = await prisma.recipe.create({
      data: { ...recipeFactory(user.id), title: "Mine" },
    });
    const theirs = await prisma.recipe.create({
      data: { ...recipeFactory(user2.id), title: "Theirs" },
    });

    await expect(
      trpc.labels.upsertLabel({
        title: "dinner",
        labelGroupId: null,
        addToRecipeIds: [mine.id, theirs.id],
      }),
    ).rejects.toThrow();

    const attached = await prisma.recipeLabel.findMany({
      where: { recipeId: { in: [mine.id, theirs.id] } },
    });
    expect(attached).toEqual([]);
  });

  test("rejects a recipe id that is not a uuid", async ({ trpc }) => {
    await expect(
      trpc.labels.upsertLabel({
        title: "dinner",
        labelGroupId: null,
        addToRecipeIds: ["not-a-uuid"],
      }),
    ).rejects.toThrow();
  });

  test("rejects a label group id that is not a uuid", async ({ trpc }) => {
    await expect(
      trpc.labels.upsertLabel({
        title: "dinner",
        labelGroupId: "not-a-uuid",
        addToRecipeIds: null,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  test("updates syncUpdatedAt only for the recipes a label is added to", async ({
    trpc,
    user,
  }) => {
    const label = await createLabelWithCleanTitle(user.id);
    await createLegacyRecipe(user.id, [label.id]);
    const recipe = await createLegacyRecipe(user.id);

    await trpc.labels.upsertLabel({
      title: label.title,
      addToRecipeIds: [recipe.id],
    });

    expect(await getRecipeIdsWithChangedSyncUpdatedAt(trpc)).toEqual([
      recipe.id,
    ]);
    await expectLegacyUpdatedAt(recipe.id);
  });

  test("updates syncUpdatedAt when upserting a label moves it to another group", async ({
    trpc,
    user,
  }) => {
    const labelGroup = await createLabelGroupForUser(user.id);
    const label = await createLabelWithCleanTitle(user.id);
    const recipe = await createLegacyRecipe(user.id, [label.id]);
    await createLegacyRecipe(user.id);

    await trpc.labels.upsertLabel({
      title: label.title,
      labelGroupId: labelGroup.id,
      addToRecipeIds: null,
    });

    expect(await getRecipeIdsWithChangedSyncUpdatedAt(trpc)).toEqual([
      recipe.id,
    ]);
    await expectLegacyUpdatedAt(recipe.id);
  });
});
