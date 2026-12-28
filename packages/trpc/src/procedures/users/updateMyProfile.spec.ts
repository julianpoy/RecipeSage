import { prisma } from "@recipesage/prisma";
import { recipeFactory } from "@recipesage/util/server/general";
import {
  test,
  anonymousTrpc,
  uniqueHandle,
  createLabelledRecipe,
  createLegacyRecipe,
  createUser,
  getRecipeIdsWithChangedSyncUpdatedAt,
  expectLegacyUpdatedAt,
  shareWithFriend,
} from "../../testutils";

const createOwnImage = (userId: string) =>
  prisma.image.create({
    data: {
      userId,
      location: "https://example.com/image.jpg",
      key: "example-key",
      json: {},
    },
  });

const { addBulkMock } = vi.hoisted(() => ({
  addBulkMock: vi.fn(),
}));

vi.mock("bullmq", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  Queue: class {
    addBulk = addBulkMock;
    on = vi.fn();
  },
}));

describe("updateMyProfile", () => {
  beforeEach(() => {
    addBulkMock.mockReset();
    addBulkMock.mockResolvedValue([]);
  });

  describe("success", () => {
    test("updates name, handle, and enableProfile", async ({ trpc, user }) => {
      const handle = uniqueHandle();

      await trpc.users.updateMyProfile({
        name: "New Name",
        handle: handle.toUpperCase(),
        enableProfile: true,
      });

      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.name).toEqual("New Name");
      expect(updated.handle).toEqual(handle);
      expect(updated.enableProfile).toEqual(true);
    });

    test("replaces the caller's profile items", async ({ trpc, user }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });

      await trpc.users.updateMyProfile({
        profileItems: [
          {
            title: "All my recipes",
            type: "all-recipes",
            visibility: "public",
          },
          {
            title: "A recipe",
            type: "recipe",
            recipeId: recipe.id,
            visibility: "public",
          },
        ],
      });

      const items = await prisma.profileItem.findMany({
        where: { userId: user.id },
        orderBy: { order: "asc" },
      });
      expect(items.map((item) => item.title)).toEqual([
        "All my recipes",
        "A recipe",
      ]);
      expect(items[1].recipeId).toEqual(recipe.id);

      await trpc.users.updateMyProfile({
        profileItems: [
          {
            title: "Only this now",
            type: "all-recipes",
            visibility: "public",
          },
        ],
      });

      const itemsAfter = await prisma.profileItem.findMany({
        where: { userId: user.id },
      });
      expect(itemsAfter.map((item) => item.title)).toEqual(["Only this now"]);
    });

    test("shares friends-only items with the current friends until they are removed or the profile is turned off", async ({
      trpc,
      user,
      user2,
    }) => {
      const { label } = await createLabelledRecipe(user.id);
      const editableRecipe = await createLegacyRecipe(user.id);
      await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
        recipeId: editableRecipe.id,
        accessLevel: "EDITOR",
      });
      const invitedUser = await createUser();
      await prisma.friendship.create({
        data: { userId: user.id, friendId: invitedUser.id },
      });
      const labelItem = {
        title: "Label",
        type: "label" as const,
        labelId: label.id,
        visibility: "friends-only" as const,
      };
      const getSharedLabelIds = async () =>
        (
          await prisma.recipeShare.findMany({
            where: { ownerUserId: user.id, type: "LABEL" },
          })
        ).map((recipeShare) => recipeShare.labelId);
      const labelIdForBoth = [label.id, label.id];

      await trpc.users.updateMyProfile({
        enableProfile: true,
        profileItems: [labelItem],
      });
      expect(await getSharedLabelIds()).toEqual(labelIdForBoth);
      expect(
        await trpc.users.getVisibleUserProfileItems({ userId: user.id }),
      ).toMatchObject([{ title: "Label", visibility: "friends-only" }]);

      await trpc.users.updateMyProfile({ enableProfile: false });
      expect(await getSharedLabelIds()).toEqual([]);

      await trpc.users.updateMyProfile({ enableProfile: true });
      expect(await getSharedLabelIds()).toEqual(labelIdForBoth);

      await prisma.recipeShare.updateMany({
        where: { labelId: label.id, recipientUserId: user2.id },
        data: { accessLevel: "EDITOR" },
      });
      await trpc.users.updateMyProfile({ profileItems: [] });
      const remainingShares = await prisma.recipeShare.findMany({
        where: { ownerUserId: user.id },
      });
      expect(remainingShares).toHaveLength(2);
      for (const { recipientUserId, accessLevel } of remainingShares) {
        expect({ recipientUserId, accessLevel }).toEqual({
          recipientUserId: user2.id,
          accessLevel: "EDITOR",
        });
      }

      await prisma.user.delete({ where: { id: invitedUser.id } });
    });

    test("sets a single profile image", async ({ trpc, user }) => {
      const image = await createOwnImage(user.id);

      await trpc.users.updateMyProfile({
        profileImageIds: [image.id],
      });

      const profileImages = await prisma.userProfileImage.findMany({
        where: { userId: user.id },
      });
      expect(profileImages.map((profileImage) => profileImage.imageId)).toEqual(
        [image.id],
      );
    });

    test("drops extra freshly-uploaded images without the multiple images capability", async ({
      trpc,
      user,
    }) => {
      const image1 = await createOwnImage(user.id);
      const image2 = await createOwnImage(user.id);

      await trpc.users.updateMyProfile({
        profileImageIds: [image1.id, image2.id],
      });

      const profileImages = await prisma.userProfileImage.findMany({
        where: { userId: user.id },
      });
      expect(profileImages.map((profileImage) => profileImage.imageId)).toEqual(
        [image1.id],
      );
    });

    test("ignores profile image ids that do not exist", async ({
      trpc,
      user,
    }) => {
      const image = await createOwnImage(user.id);

      await trpc.users.updateMyProfile({
        profileImageIds: [image.id, "00000000-0000-0000-0000-000000000000"],
      });

      const profileImages = await prisma.userProfileImage.findMany({
        where: { userId: user.id },
      });
      expect(profileImages.map((profileImage) => profileImage.imageId)).toEqual(
        [image.id],
      );
    });

    test("clears profile images when passed an empty array", async ({
      trpc,
      user,
    }) => {
      const image = await createOwnImage(user.id);
      await trpc.users.updateMyProfile({ profileImageIds: [image.id] });

      await trpc.users.updateMyProfile({ profileImageIds: [] });

      const profileImages = await prisma.userProfileImage.findMany({
        where: { userId: user.id },
      });
      expect(profileImages).toHaveLength(0);
    });

    test("enqueues only the removed profile images for deletion", async ({
      trpc,
      user,
    }) => {
      const keptImage = await createOwnImage(user.id);
      const removedImage = await createOwnImage(user.id);
      await prisma.userProfileImage.createMany({
        data: [
          { userId: user.id, imageId: keptImage.id, order: 0 },
          { userId: user.id, imageId: removedImage.id, order: 1 },
        ],
      });

      await trpc.users.updateMyProfile({ profileImageIds: [keptImage.id] });

      expect(addBulkMock).toHaveBeenCalledWith([
        expect.objectContaining({
          data: { imageIds: [removedImage.id] },
        }),
      ]);
    });

    test("does not enqueue images when profile images are not updated", async ({
      trpc,
      user,
    }) => {
      const image = await createOwnImage(user.id);
      await prisma.userProfileImage.create({
        data: { userId: user.id, imageId: image.id, order: 0 },
      });

      await trpc.users.updateMyProfile({ name: "New name" });

      expect(addBulkMock).not.toHaveBeenCalled();
    });

    test("drops another user's image", async ({ trpc, user, user2 }) => {
      const ownFresh = await createOwnImage(user.id);
      const ownFreshExtra = await createOwnImage(user.id);
      const othersImage = await createOwnImage(user2.id);

      await trpc.users.updateMyProfile({
        profileImageIds: [ownFresh.id, ownFreshExtra.id, othersImage.id],
      });

      const profileImages = await prisma.userProfileImage.findMany({
        where: { userId: user.id },
        orderBy: { order: "asc" },
      });
      expect(profileImages.map((profileImage) => profileImage.imageId)).toEqual(
        [ownFresh.id],
      );
    });

    test("keeps own images older than a day without the multiple images capability", async ({
      trpc,
      user,
    }) => {
      const ownFresh = await createOwnImage(user.id);
      const ownOld = await prisma.image.create({
        data: {
          userId: user.id,
          location: "https://example.com/image.jpg",
          key: "example-key-old",
          json: {},
          createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        },
      });

      await trpc.users.updateMyProfile({
        profileImageIds: [ownFresh.id, ownOld.id],
      });

      const profileImages = await prisma.userProfileImage.findMany({
        where: { userId: user.id },
        orderBy: { order: "asc" },
      });
      expect(profileImages.map((profileImage) => profileImage.imageId)).toEqual(
        [ownFresh.id, ownOld.id],
      );
    });

    test("updates syncUpdatedAt of sent recipes when the sender changes their name in their profile", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const sentRecipe = await createLegacyRecipe(user2.id, [], user.id);
      await createLegacyRecipe(user2.id);

      await trpc.users.updateMyProfile({ name: "renamed" });

      expect(await getRecipeIdsWithChangedSyncUpdatedAt(trpc2)).toEqual([
        sentRecipe.id,
      ]);
      await expectLegacyUpdatedAt(sentRecipe.id);
    });
  });

  describe("error", () => {
    test("rejects an invalid handle", async ({ trpc }) => {
      await expect(
        trpc.users.updateMyProfile({ handle: "not a valid handle!" }),
      ).rejects.toThrow("Handle must only contain");
    });

    test("rejects a handle already in use by another account", async ({
      trpc,
      user2,
    }) => {
      const handle = uniqueHandle();

      await prisma.user.update({
        where: { id: user2.id },
        data: { handle },
      });

      await expect(trpc.users.updateMyProfile({ handle })).rejects.toThrow(
        "already in use",
      );
    });

    test("rejects a handle already in use regardless of casing", async ({
      trpc,
      user2,
    }) => {
      const handle = uniqueHandle();

      await prisma.user.update({
        where: { id: user2.id },
        data: { handle },
      });

      await expect(
        trpc.users.updateMyProfile({ handle: handle.toUpperCase() }),
      ).rejects.toThrow("already in use");
    });

    test("rejects pinning a recipe the caller does not own", async ({
      trpc,
      user,
      user2,
    }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user2.id),
      });

      await expect(
        trpc.users.updateMyProfile({
          profileItems: [
            {
              title: "Their recipe",
              type: "recipe",
              visibility: "public",
              recipeId: recipe.id,
            },
          ],
        }),
      ).rejects.toThrow("your own recipes");

      const profileItems = await prisma.profileItem.findMany({
        where: { userId: user.id },
      });
      expect(profileItems).toHaveLength(0);
    });

    test("rejects pinning a label the caller does not own", async ({
      trpc,
      user2,
    }) => {
      const label = await prisma.label.create({
        data: { userId: user2.id, title: "Their label" },
      });

      await expect(
        trpc.users.updateMyProfile({
          profileItems: [
            {
              title: "Their label",
              type: "label",
              visibility: "public",
              labelId: label.id,
            },
          ],
        }),
      ).rejects.toThrow("your own labels");
    });

    test("throws when the caller is not logged in", async () => {
      await expect(
        anonymousTrpc.users.updateMyProfile({ name: "Nope" }),
      ).rejects.toThrow("Must be logged in");
    });
  });
});
