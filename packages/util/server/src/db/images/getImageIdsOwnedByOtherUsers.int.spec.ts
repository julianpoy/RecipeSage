import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { faker } from "@faker-js/faker";
import { prisma, type User } from "@recipesage/prisma";
import {
  recipeFactory,
  recipeVersionFactory,
  userFactory,
} from "../../general/factories";
import { getImageIdsOwnedByOtherUsers } from "./getImageIdsOwnedByOtherUsers";

describe("getImageIdsOwnedByOtherUsers", () => {
  let user: User;
  let otherUser: User;
  const imageIds: string[] = [];

  const createImage = async (userId: string | null) => {
    const image = await prisma.image.create({
      data: {
        userId,
        location: "https://example.com/image.jpg",
        key: faker.string.alphanumeric(20),
        json: {},
      },
    });
    imageIds.push(image.id);
    return image.id;
  };

  const createRecipeWithImages = async (
    userId: string,
    recipeImageIds: string[],
    versionImageIds: string[] = [],
  ) => {
    const toLinks = (linkedImageIds: string[]) => ({
      create: linkedImageIds.map((imageId, order) => ({ imageId, order })),
    });
    const recipe = await prisma.recipe.create({
      data: {
        ...recipeFactory(userId),
        recipeImages: toLinks(recipeImageIds),
      },
    });
    await prisma.recipeVersion.create({
      data: {
        ...recipeVersionFactory(recipe.id),
        recipeVersionImages: toLinks(versionImageIds),
      },
    });
  };

  beforeEach(async () => {
    user = await prisma.user.create({ data: userFactory() });
    otherUser = await prisma.user.create({ data: userFactory() });
  });

  afterEach(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [user.id, otherUser.id] } },
    });
    await prisma.image.deleteMany({ where: { id: { in: imageIds } } });
    imageIds.length = 0;
  });

  it("returns the images of others on the user's recipes and versions", async () => {
    const ownImageId = await createImage(user.id);
    const otherImageId = await createImage(otherUser.id);
    const unownedImageId = await createImage(null);
    const otherVersionImageId = await createImage(otherUser.id);
    await createRecipeWithImages(
      user.id,
      [ownImageId, otherImageId, unownedImageId],
      [ownImageId, otherImageId, otherVersionImageId],
    );

    const result = await prisma.$transaction((tx) =>
      getImageIdsOwnedByOtherUsers(user.id, tx),
    );

    expect([...result].sort()).toEqual(
      [otherImageId, unownedImageId, otherVersionImageId].sort(),
    );
  });

  it("ignores the recipes of other users", async () => {
    await createRecipeWithImages(otherUser.id, [
      await createImage(otherUser.id),
    ]);

    const result = await prisma.$transaction((tx) =>
      getImageIdsOwnedByOtherUsers(user.id, tx),
    );

    expect(result).toEqual([]);
  });
});
