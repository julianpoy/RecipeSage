import { prisma } from "@recipesage/prisma";
import {
  friendshipFactory,
  recipeFactory,
  discoverRecipeFactory,
} from "@recipesage/util/server/general";
import {
  test,
  anonymousTrpc,
  createImage,
  createRecipeWithImage,
  createLegacyRecipe,
  linkRecipesBothWays,
  getRecipeIdsWithChangedSyncUpdatedAt,
  expectLegacyUpdatedAt,
} from "../../testutils";

const { revokeAuthorizationTokenMock } = vi.hoisted(() => ({
  revokeAuthorizationTokenMock: vi.fn(),
}));

vi.mock("apple-signin-auth", () => ({
  default: {
    revokeAuthorizationToken: revokeAuthorizationTokenMock,
    getClientSecret: () => "test-client-secret",
  },
}));

const { addBulkMock, broadcastWSEventMock } = vi.hoisted(() => ({
  addBulkMock: vi.fn(),
  broadcastWSEventMock: vi.fn(),
}));

vi.mock("@recipesage/util/server/general", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@recipesage/util/server/general")>()),
  broadcastWSEventIgnoringErrors: broadcastWSEventMock,
}));

vi.mock("bullmq", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  Queue: class {
    addBulk = addBulkMock;
    on = vi.fn();
  },
}));

describe("deleteUser", () => {
  beforeEach(() => {
    revokeAuthorizationTokenMock.mockReset();
    broadcastWSEventMock.mockReset();
    addBulkMock.mockReset();
    addBulkMock.mockResolvedValue([]);
  });

  describe("friends", () => {
    test("notifies the friends of the caller", async ({
      trpc,
      user,
      user2,
    }) => {
      await prisma.friendship.createMany({
        data: friendshipFactory(user.id, user2.id),
      });

      await trpc.users.deleteUser();

      expect(broadcastWSEventMock.mock.calls).toEqual([
        [user2.id, "friendships:updated", {}],
      ]);
    });
  });

  describe("apple auth token", () => {
    test("revokes the caller's Apple refresh tokens", async ({
      trpc,
      user,
    }) => {
      revokeAuthorizationTokenMock.mockResolvedValue("");
      await prisma.appleAuthToken.create({
        data: {
          userId: user.id,
          clientId: "com.recipesage.ios",
          appleUserId: "apple-user-id",
          refreshToken: "test-refresh-token",
        },
      });

      await trpc.users.deleteUser();

      expect(revokeAuthorizationTokenMock).toHaveBeenCalledWith(
        "test-refresh-token",
        expect.objectContaining({
          clientID: "com.recipesage.ios",
          tokenTypeHint: "refresh_token",
        }),
      );
      const appleAuthToken = await prisma.appleAuthToken.findFirst({
        where: { userId: user.id },
      });
      expect(appleAuthToken).toBeNull();
    });

    test("deletes the account when the revoke fails", async ({
      trpc,
      user,
    }) => {
      revokeAuthorizationTokenMock.mockRejectedValue(new Error("failed"));
      await prisma.appleAuthToken.create({
        data: {
          userId: user.id,
          clientId: "com.recipesage.ios",
          appleUserId: "apple-user-id",
          refreshToken: "test-refresh-token",
        },
      });

      await trpc.users.deleteUser();

      const deleted = await prisma.user.findUnique({
        where: { id: user.id },
      });
      expect(deleted).toBeNull();
    });
  });

  describe("success", () => {
    test("deletes the caller's account", async ({ trpc, user }) => {
      const response = await trpc.users.deleteUser();
      expect(response).toEqual("Deleted");

      const deleted = await prisma.user.findUnique({
        where: { id: user.id },
      });
      expect(deleted).toBeNull();
    });

    test("enqueues a friend's photo on the caller's recipe", async ({
      trpc,
      user,
      user2,
    }) => {
      const image = await createImage(user2.id);
      await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          recipeImages: { create: { imageId: image.id, order: 0 } },
        },
      });

      await trpc.users.deleteUser();

      expect(addBulkMock).toHaveBeenCalledWith([
        expect.objectContaining({
          data: { imageIds: [image.id] },
        }),
      ]);
    });

    test("deletes the caller's recipes", async ({ trpc, user }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });

      await trpc.users.deleteUser();

      const deletedRecipe = await prisma.recipe.findUnique({
        where: { id: recipe.id },
      });
      expect(deletedRecipe).toBeNull();
    });

    test("does not delete another user's recipes", async ({ trpc, user2 }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user2.id),
      });

      await trpc.users.deleteUser();

      const otherRecipe = await prisma.recipe.findUnique({
        where: { id: recipe.id },
      });
      expect(otherRecipe?.id).toEqual(recipe.id);
    });

    test("enqueues the caller's images for deletion", async ({
      trpc,
      user,
    }) => {
      const image = await prisma.image.create({
        data: {
          userId: user.id,
          location: "https://example.com/image.jpg",
          key: "example-key",
          json: {},
        },
      });
      const discoverRecipe = await prisma.discoverRecipe.create({
        data: discoverRecipeFactory(user.id),
      });
      await prisma.discoverRecipeImage.create({
        data: {
          discoverRecipeId: discoverRecipe.id,
          imageId: image.id,
          order: 0,
        },
      });

      await trpc.users.deleteUser();

      expect(addBulkMock).toHaveBeenCalledWith([
        expect.objectContaining({
          data: { imageIds: [image.id] },
        }),
      ]);
    });

    test("does not enqueue images used by another user's recipe", async ({
      trpc,
      user,
      user2,
    }) => {
      const image = await prisma.image.create({
        data: {
          userId: user.id,
          location: "https://example.com/image.jpg",
          key: "example-key",
          json: {},
        },
      });
      await prisma.recipe.create({
        data: {
          ...recipeFactory(user2.id),
          recipeImages: {
            createMany: {
              data: [{ imageId: image.id, order: 0 }],
            },
          },
        },
      });

      await trpc.users.deleteUser();

      expect(addBulkMock).not.toHaveBeenCalled();
    });

    test("updates syncUpdatedAt of a friend's linked recipes when an account is deleted", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      const friendRecipe = await createLegacyRecipe(user2.id);
      await linkRecipesBothWays(recipe.id, friendRecipe.id);

      await trpc.users.deleteUser();

      expect(await getRecipeIdsWithChangedSyncUpdatedAt(trpc2)).toEqual([
        friendRecipe.id,
      ]);
      await expectLegacyUpdatedAt(friendRecipe.id);
    });

    test("updates syncUpdatedAt of sent recipes when the sender deletes their account", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const sentRecipe = await createLegacyRecipe(user2.id, [], user.id);
      await createLegacyRecipe(user2.id);

      await trpc.users.deleteUser();

      expect(await getRecipeIdsWithChangedSyncUpdatedAt(trpc2)).toEqual([
        sentRecipe.id,
      ]);
      await expectLegacyUpdatedAt(sentRecipe.id);
    });
  });

  describe("error", () => {
    test("throws when the caller is not logged in", async () => {
      await expect(anonymousTrpc.users.deleteUser()).rejects.toThrow(
        "Must be logged in",
      );
    });

    test("keeps the account when the image deletion cannot be enqueued", async ({
      trpc,
      user,
    }) => {
      const { recipe } = await createRecipeWithImage(user.id);
      addBulkMock.mockRejectedValue(new Error("Connection is closed"));

      await expect(trpc.users.deleteUser()).rejects.toThrow();

      expect(
        (await prisma.user.findUnique({ where: { id: user.id } }))?.id,
      ).toEqual(user.id);
      expect(
        (await prisma.recipe.findUnique({ where: { id: recipe.id } }))?.id,
      ).toEqual(recipe.id);
    });
  });
});
