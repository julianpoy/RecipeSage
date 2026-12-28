import { createFriendship, test } from "../../testutils";

describe("sharing shopping lists", () => {
  test("lets a friend change the list until the owner stops sharing it", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    await createFriendship(user.id, user2.id);
    const { id } = await trpc.shoppingLists.createShoppingList({
      title: "Weekend",
      collaboratorUserIds: [user2.id],
    });
    const addItem = (title: string) =>
      trpc2.shoppingLists.createShoppingListItems({
        shoppingListId: id,
        items: [{ title, recipeId: null }],
      });

    const received = await trpc2.shoppingLists.getShoppingLists();
    expect(received.map((shoppingList) => shoppingList.id)).toEqual([id]);

    await addItem("Milk");
    const items = await trpc.shoppingLists.getShoppingListItems({
      shoppingListId: id,
    });
    expect(items.map((item) => item.title)).toEqual(["Milk"]);

    await trpc.shoppingLists.updateShoppingList({
      id,
      collaboratorUserIds: [],
    });
    expect(await trpc2.shoppingLists.getShoppingLists()).toEqual([]);
    await expect(addItem("Bread")).rejects.toThrow("do not have access");
  });

  test("keeps the list shared when friends part, and ends it when one blocks the other", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    await createFriendship(user.id, user2.id);
    await trpc.shoppingLists.createShoppingList({
      title: "Weekend",
      collaboratorUserIds: [user2.id],
    });

    await trpc.users.deleteFriendship({ friendId: user2.id });
    expect(await trpc2.shoppingLists.getShoppingLists()).toHaveLength(1);

    await trpc.users.blockUser({ userId: user2.id });
    expect(await trpc2.shoppingLists.getShoppingLists()).toEqual([]);
  });
});
