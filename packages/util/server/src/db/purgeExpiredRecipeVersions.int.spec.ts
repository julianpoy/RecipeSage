import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { prisma, Recipe, User } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import { purgeExpiredRecipeVersions } from "./purgeExpiredRecipeVersions";
import {
  recipeFactory,
  recipeVersionFactory,
  userFactory,
} from "../general/factories";

const { enqueueImageDeletionMock } = vi.hoisted(() => ({
  enqueueImageDeletionMock: vi.fn(),
}));

vi.mock("../general/queue/imageDeletion/enqueueImageDeletion", () => ({
  enqueueImageDeletion: enqueueImageDeletionMock,
}));

const DAY_MS = 24 * 60 * 60 * 1000;

describe("purgeExpiredRecipeVersions", () => {
  let user: User;
  let recipe: Recipe;
  const imageIds: string[] = [];

  beforeEach(async () => {
    enqueueImageDeletionMock.mockReset();
    user = await prisma.user.create({ data: userFactory() });
    recipe = await prisma.recipe.create({ data: recipeFactory(user.id) });
  });

  afterEach(async () => {
    await prisma.user.deleteMany({ where: { id: user.id } });
    await prisma.image.deleteMany({ where: { id: { in: imageIds } } });
    imageIds.length = 0;
  });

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

  const createVersion = (ageInDays: number, versionImageIds: string[]) =>
    prisma.recipeVersion.create({
      data: {
        ...recipeVersionFactory(recipe.id),
        replacedAt: new Date(Date.now() - ageInDays * DAY_MS),
        recipeVersionImages: {
          createMany: {
            data: versionImageIds.map((imageId, order) => ({
              imageId,
              order,
            })),
          },
        },
      },
    });

  it("deletes versions older than a year and keeps the others", async () => {
    await createVersion(370, []);
    const recent = await createVersion(360, []);

    await purgeExpiredRecipeVersions();

    const remaining = await prisma.recipeVersion.findMany({
      where: { recipeId: recipe.id },
    });
    expect(remaining.map((version) => version.id)).toEqual([recent.id]);
  });

  it("enqueues only the images that nothing else uses", async () => {
    const unusedImage = await createImage();
    const recipeImage = await createImage();
    const versionImage = await createImage();
    await prisma.recipeImage.create({
      data: { recipeId: recipe.id, imageId: recipeImage.id, order: 0 },
    });
    await createVersion(370, [unusedImage.id, recipeImage.id, versionImage.id]);
    await createVersion(360, [versionImage.id]);

    await purgeExpiredRecipeVersions();

    expect(enqueueImageDeletionMock).toHaveBeenCalledWith(
      [unusedImage.id],
      user.id,
    );
    const enqueuedImageIds = enqueueImageDeletionMock.mock.calls.flatMap(
      ([enqueuedIds]) => enqueuedIds,
    );
    expect(enqueuedImageIds).not.toContain(recipeImage.id);
    expect(enqueuedImageIds).not.toContain(versionImage.id);
  });
});
