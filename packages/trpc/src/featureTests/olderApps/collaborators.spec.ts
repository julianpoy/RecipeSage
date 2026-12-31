import { prisma } from "@recipesage/prisma";
import { profileItemFactory } from "@recipesage/util/server/general";
import {
  createOlderAppCaller,
  enableProfileForUser,
  test,
} from "../../testutils";

describe("sharing a shopping list or a meal plan with someone who is not a friend", () => {
  const getSharingCalls = async (
    trpc: ReturnType<typeof createOlderAppCaller>,
    userId: string,
  ) => {
    const title = "Weekend";
    const collaboratorUserIds = [userId];
    const [shoppingList, mealPlan] = await Promise.all([
      trpc.shoppingLists.createShoppingList({ title, collaboratorUserIds: [] }),
      trpc.mealPlans.createMealPlan({ title, collaboratorUserIds: [] }),
    ]);

    return [
      () =>
        trpc.shoppingLists.createShoppingList({ title, collaboratorUserIds }),
      () =>
        trpc.shoppingLists.updateShoppingList({
          id: shoppingList.id,
          collaboratorUserIds,
        }),
      () => trpc.mealPlans.createMealPlan({ title, collaboratorUserIds }),
      () =>
        trpc.mealPlans.updateMealPlan({ id: mealPlan.id, collaboratorUserIds }),
    ];
  };

  test("makes them friends in an older app, without sharing friends-only items", async ({
    session,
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
    const friendshipsWhere = {
      userId: { in: [user.id, user2.id] },
      friendId: { in: [user.id, user2.id] },
    };

    const calls = await getSharingCalls(
      createOlderAppCaller(session),
      user2.id,
    );
    for (const call of calls) {
      await prisma.friendship.deleteMany({ where: friendshipsWhere });
      await call();
      expect(
        await prisma.friendship.count({ where: friendshipsWhere }),
      ).toEqual(2);
    }

    expect(
      await prisma.recipeShare.count({ where: { ownerUserId: user.id } }),
    ).toEqual(0);
  });

  test("is rejected in a newer app", async ({ trpc, user2 }) => {
    for (const call of await getSharingCalls(trpc, user2.id)) {
      await expect(call()).rejects.toThrow("with your friends");
    }
  });
});
