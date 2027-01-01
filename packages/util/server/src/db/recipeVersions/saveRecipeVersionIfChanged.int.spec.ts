import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { prisma, Recipe, User } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import { getRecipeWithImageIds } from "../recipes/getRecipeWithImageIds";
import {
  MAX_VERSIONS_PER_RECIPE,
  saveRecipeVersionIfChanged,
} from "./saveRecipeVersionIfChanged";
import {
  recipeFactory,
  recipeVersionFactory,
  userFactory,
} from "../../general/factories";

describe("saveRecipeVersionIfChanged", () => {
  let user: User;
  let recipe: Recipe;
  const imageIds: string[] = [];

  const createImage = async () => {
    const image = await prisma.image.create({
      data: {
        userId: user.id,
        location: "https://example.com/image.jpg",
        key: faker.string.alphanumeric(20),
        json: {},
      },
    });
    imageIds.push(image.id);
    return image;
  };

  beforeEach(async () => {
    user = await prisma.user.create({ data: userFactory() });
    recipe = await prisma.recipe.create({ data: recipeFactory(user.id) });
  });

  afterEach(async () => {
    await prisma.user.deleteMany({ where: { id: user.id } });
    await prisma.image.deleteMany({ where: { id: { in: imageIds } } });
    imageIds.length = 0;
  });

  const updateTitle = (title: string) =>
    prisma.$transaction(async (tx) => {
      const previousRecipe = await getRecipeWithImageIds(recipe.id, tx);
      await tx.recipe.update({ where: { id: recipe.id }, data: { title } });
      return saveRecipeVersionIfChanged(
        { previousRecipe, changedByUserId: user.id },
        tx,
      );
    });

  it("saves the previous recipe", async () => {
    await updateTitle("changed");

    const versions = await prisma.recipeVersion.findMany({
      where: { recipeId: recipe.id },
    });
    expect(versions.map(({ title }) => title)).toEqual([recipe.title]);
  });

  it("keeps the version when the user who changed the recipe is deleted", async () => {
    const editor = await prisma.user.create({ data: userFactory() });
    await prisma.$transaction(async (tx) => {
      const previousRecipe = await getRecipeWithImageIds(recipe.id, tx);
      await tx.recipe.update({
        where: { id: recipe.id },
        data: { title: "changed" },
      });
      await saveRecipeVersionIfChanged(
        { previousRecipe, changedByUserId: editor.id },
        tx,
      );
    });
    const where = { recipeId: recipe.id };
    const version = await prisma.recipeVersion.findFirstOrThrow({ where });
    expect(version.changedByUserId).toEqual(editor.id);

    await prisma.user.delete({ where: { id: editor.id } });

    const keptVersion = await prisma.recipeVersion.findFirstOrThrow({ where });
    expect(keptVersion.id).toEqual(version.id);
    expect(keptVersion.changedByUserId).toBeNull();
  });

  it("does not save a version when nothing changed", async () => {
    await updateTitle(recipe.title);

    expect(
      await prisma.recipeVersion.count({ where: { recipeId: recipe.id } }),
    ).toEqual(0);
  });

  it("returns the images of a deleted version that the recipe does not use", async () => {
    const recipeImage = await createImage();
    const oldImage = await createImage();
    await prisma.recipeImage.create({
      data: { recipeId: recipe.id, imageId: recipeImage.id, order: 0 },
    });
    await prisma.recipeVersion.createMany({
      data: Array.from({ length: MAX_VERSIONS_PER_RECIPE - 1 }, () =>
        recipeVersionFactory(recipe.id),
      ),
    });
    await prisma.recipeVersion.create({
      data: {
        ...recipeVersionFactory(recipe.id),
        replacedAt: new Date(Date.now() - 60000),
        recipeVersionImages: {
          createMany: {
            data: [
              { imageId: recipeImage.id, order: 0 },
              { imageId: oldImage.id, order: 1 },
            ],
          },
        },
      },
    });

    expect(await updateTitle("changed")).toEqual({
      possiblyUnusedImageIds: [oldImage.id],
    });
  });
});
