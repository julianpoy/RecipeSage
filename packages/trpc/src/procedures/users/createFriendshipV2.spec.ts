import { prisma } from "@recipesage/prisma";
import { profileItemFactory } from "@recipesage/util/server/general";
import { anonymousTrpc, enableProfileForUser, test } from "../../testutils";

describe("createFriendshipV2", () => {
  describe("success", () => {
    test("creates a friendship from the caller to another user", async ({
      trpc,
      user,
      user2,
    }) => {
      const result = await trpc.users.createFriendshipV2({
        friendId: user2.id,
      });
      expect(result).toEqual("Created");

      const friendships = await prisma.friendship.findMany({
        where: { userId: user.id, friendId: user2.id },
      });
      expect(friendships).toHaveLength(1);
    });

    test("does not create duplicate friendships when called twice", async ({
      trpc,
      user,
      user2,
    }) => {
      await trpc.users.createFriendshipV2({ friendId: user2.id });
      await trpc.users.createFriendshipV2({ friendId: user2.id });

      const friendships = await prisma.friendship.findMany({
        where: { userId: user.id, friendId: user2.id },
      });
      expect(friendships).toHaveLength(1);
    });

    test("accepting an incoming request results in a mutual friendship", async ({
      trpc,
      user,
      user2,
    }) => {
      await prisma.friendship.create({
        data: { userId: user2.id, friendId: user.id },
      });

      await trpc.users.createFriendshipV2({ friendId: user2.id });

      const friendships = await prisma.friendship.findMany({
        where: {
          OR: [
            { userId: user.id, friendId: user2.id },
            { userId: user2.id, friendId: user.id },
          ],
        },
      });
      expect(friendships).toHaveLength(2);
    });

    test("does not share friends-only items that an older app saved", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      await enableProfileForUser(user.id);
      await prisma.profileItem.create({
        data: profileItemFactory({
          userId: user.id,
          type: "all-recipes",
          visibility: "friends-only",
        }),
      });

      await trpc.users.createFriendshipV2({ friendId: user2.id });
      await trpc2.users.createFriendshipV2({ friendId: user.id });

      expect(
        await prisma.recipeShare.count({ where: { ownerUserId: user.id } }),
      ).toEqual(0);
    });
  });

  describe("error", () => {
    test("rejects friending yourself", async ({ trpc, user }) => {
      await expect(
        trpc.users.createFriendshipV2({ friendId: user.id }),
      ).rejects.toThrow("can't create a friendship with yourself");
    });

    test("throws when the target user does not exist", async ({ trpc }) => {
      await expect(
        trpc.users.createFriendshipV2({
          friendId: "00000000-0000-0000-0000-000000000000",
        }),
      ).rejects.toThrow("No user found with that id");
    });

    test("throws when the caller has blocked the target user", async ({
      trpc,
      user,
      user2,
    }) => {
      await prisma.userBlock.create({
        data: { blockerUserId: user.id, blockedUserId: user2.id },
      });

      await expect(
        trpc.users.createFriendshipV2({ friendId: user2.id }),
      ).rejects.toThrow("No user found with that id");
    });

    test("throws when the target user has blocked the caller", async ({
      trpc,
      user,
      user2,
    }) => {
      await prisma.userBlock.create({
        data: { blockerUserId: user2.id, blockedUserId: user.id },
      });

      await expect(
        trpc.users.createFriendshipV2({ friendId: user2.id }),
      ).rejects.toThrow("No user found with that id");

      const friendship = await prisma.friendship.findFirst({
        where: { userId: user.id, friendId: user2.id },
      });
      expect(friendship).toBeNull();
    });

    test("throws when the caller is not logged in", async ({ user2 }) => {
      await expect(
        anonymousTrpc.users.createFriendshipV2({ friendId: user2.id }),
      ).rejects.toThrow("Must be logged in");
    });
  });
});
