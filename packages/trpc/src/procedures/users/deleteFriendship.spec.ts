import { prisma } from "@recipesage/prisma";
import {
  anonymousTrpc,
  createFriendship,
  createUser,
  test,
} from "../../testutils";

describe("deleteFriendship", () => {
  describe("success", () => {
    test("removes the friendship in both directions", async ({
      trpc,
      user,
      user2,
    }) => {
      await createFriendship(user.id, user2.id);

      await trpc.users.deleteFriendship({ friendId: user2.id });

      const friendships = await prisma.friendship.findMany({
        where: {
          OR: [
            { userId: user.id, friendId: user2.id },
            { userId: user2.id, friendId: user.id },
          ],
        },
      });
      expect(friendships).toHaveLength(0);
    });

    test("ends the shopping lists and meal plans that the two share, and keeps the other people", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const user3 = await createUser();
      await createFriendship(user.id, user2.id);
      await createFriendship(user.id, user3.id);
      const { id: shoppingListId } =
        await trpc.shoppingLists.createShoppingList({
          title: "Weekend",
          collaboratorUserIds: [user2.id, user3.id],
        });
      await trpc2.mealPlans.createMealPlan({
        title: "This week",
        collaboratorUserIds: [user.id],
      });

      await trpc.users.deleteFriendship({ friendId: user2.id });

      const collaborators = await prisma.shoppingListCollaborator.findMany({
        where: { shoppingListId },
      });
      expect(collaborators.map(({ userId }) => userId)).toEqual([user3.id]);
      expect(await trpc.mealPlans.getMealPlans()).toEqual([]);

      await prisma.user.delete({ where: { id: user3.id } });
    });

    test("succeeds when no friendship exists", async ({ trpc, user2 }) => {
      await expect(
        trpc.users.deleteFriendship({ friendId: user2.id }),
      ).resolves.toEqual("Ok");
    });
  });

  describe("error", () => {
    test("throws when the caller is not logged in", async ({ user2 }) => {
      await expect(
        anonymousTrpc.users.deleteFriendship({ friendId: user2.id }),
      ).rejects.toThrow("Must be logged in");
    });
  });
});
