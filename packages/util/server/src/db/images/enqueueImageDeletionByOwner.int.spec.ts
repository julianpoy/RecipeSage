import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { prisma, User } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import { enqueueImageDeletionByOwner } from "./enqueueImageDeletionByOwner";
import { userFactory } from "../../general/factories";

const { enqueueImageDeletionMock } = vi.hoisted(() => ({
  enqueueImageDeletionMock: vi.fn(),
}));

vi.mock("../../general/queue/imageDeletion/enqueueImageDeletion", () => ({
  enqueueImageDeletion: enqueueImageDeletionMock,
}));

describe("enqueueImageDeletionByOwner", () => {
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
    return image;
  };

  beforeEach(async () => {
    enqueueImageDeletionMock.mockReset();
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

  it("enqueues each image under its own owner", async () => {
    const image = await createImage(user.id);
    const otherImage = await createImage(otherUser.id);
    const unownedImage = await createImage(null);

    await enqueueImageDeletionByOwner([
      image.id,
      image.id,
      otherImage.id,
      unownedImage.id,
    ]);

    expect(enqueueImageDeletionMock).toHaveBeenCalledTimes(3);
    expect(enqueueImageDeletionMock).toHaveBeenCalledWith([image.id], user.id);
    expect(enqueueImageDeletionMock).toHaveBeenCalledWith(
      [otherImage.id],
      otherUser.id,
    );
    expect(enqueueImageDeletionMock).toHaveBeenCalledWith(
      [unownedImage.id],
      null,
    );
  });

  it("enqueues nothing when there are no images", async () => {
    await enqueueImageDeletionByOwner([]);

    expect(enqueueImageDeletionMock).not.toHaveBeenCalled();
  });
});
