import { prisma } from "@recipesage/prisma";
import { profileItemFactory } from "@recipesage/util/server/general";
import {
  anonymousTrpc,
  createLegacyRecipe,
  createOlderAppCaller,
  enableProfileForUser,
  test,
} from "../../testutils";

describe("createFriendship", () => {
  describe("success", () => {
    test("creates a friendship from the caller to another user", async ({
      trpc,
      user,
      user2,
    }) => {
      const result = await trpc.users.createFriendship({ friendId: user2.id });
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
      await trpc.users.createFriendship({ friendId: user2.id });
      await trpc.users.createFriendship({ friendId: user2.id });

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

      await trpc.users.createFriendship({ friendId: user2.id });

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

    test("shares friends-only items when a request that an older app sent is accepted", async ({
      session,
      trpc2,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      await enableProfileForUser(user.id);
      await prisma.profileItem.create({
        data: {
          ...profileItemFactory({
            userId: user.id,
            type: "recipe",
            visibility: "friends-only",
          }),
          recipeId: recipe.id,
        },
      });
      const sharesWhere = { ownerUserId: user.id, recipientUserId: user2.id };
      const olderAppTrpc = createOlderAppCaller(session);

      await olderAppTrpc.users.createFriendship({ friendId: user2.id });
      expect(await prisma.recipeShare.count({ where: sharesWhere })).toEqual(0);

      await trpc2.users.createFriendship({ friendId: user.id });
      expect(
        await prisma.recipeShare.findMany({ where: sharesWhere }),
      ).toMatchObject([{ recipeId: recipe.id, accessLevel: "VIEWER" }]);

      await prisma.recipeShare.deleteMany({ where: sharesWhere });
      await olderAppTrpc.users.createFriendship({ friendId: user2.id });
      expect(await prisma.recipeShare.count({ where: sharesWhere })).toEqual(0);
    });

    test("shares only the friends-only items of the user who accepts in an older app", async ({
      session,
      trpc2,
      user,
      user2,
    }) => {
      for (const userId of [user.id, user2.id]) {
        await enableProfileForUser(userId);
        await prisma.profileItem.create({
          data: profileItemFactory({
            userId,
            type: "all-recipes",
            visibility: "friends-only",
          }),
        });
      }

      await trpc2.users.createFriendship({ friendId: user.id });
      await createOlderAppCaller(session).users.createFriendship({
        friendId: user2.id,
      });

      const recipeShares = await prisma.recipeShare.findMany({
        where: { ownerUserId: { in: [user.id, user2.id] } },
      });
      expect(recipeShares).toMatchObject([
        { ownerUserId: user.id, recipientUserId: user2.id },
      ]);
    });
  });

  describe("error", () => {
    test("rejects friending yourself", async ({ trpc, user }) => {
      await expect(
        trpc.users.createFriendship({ friendId: user.id }),
      ).rejects.toThrow("can't create a friendship with yourself");
    });

    test("throws when the target user does not exist", async ({ trpc }) => {
      await expect(
        trpc.users.createFriendship({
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
        trpc.users.createFriendship({ friendId: user2.id }),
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
        trpc.users.createFriendship({ friendId: user2.id }),
      ).rejects.toThrow("No user found with that id");

      const friendship = await prisma.friendship.findFirst({
        where: { userId: user.id, friendId: user2.id },
      });
      expect(friendship).toBeNull();
    });

    test("throws when the caller is not logged in", async ({ user2 }) => {
      await expect(
        anonymousTrpc.users.createFriendship({ friendId: user2.id }),
      ).rejects.toThrow("Must be logged in");
    });
  });
});
