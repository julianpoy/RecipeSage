import { prisma } from "@recipesage/prisma";
import { createUser, test } from "../../testutils";

describe("updateShoppingListCollaborators", () => {
  test("adds and removes people without changing the others", async ({
    trpc,
    user,
    user2,
  }) => {
    const otherUser = await createUser();
    const { id } = await prisma.shoppingList.create({
      data: {
        title: "shared",
        userId: user.id,
        collaboratorUsers: { create: { userId: otherUser.id } },
      },
    });
    const getCollaboratorIds = async () => {
      const collaborators = await prisma.shoppingListCollaborator.findMany({
        where: { shoppingListId: id },
      });
      return collaborators.map((collaborator) => collaborator.userId).sort();
    };

    await trpc.shoppingLists.updateShoppingListCollaborators({
      id,
      addUserIds: [user2.id, otherUser.id],
    });
    expect(await getCollaboratorIds()).toEqual([otherUser.id, user2.id].sort());

    await trpc.shoppingLists.updateShoppingListCollaborators({
      id,
      removeUserIds: [otherUser.id],
    });
    expect(await getCollaboratorIds()).toEqual([user2.id]);

    await prisma.user.delete({ where: { id: otherUser.id } });
  });

  test("rejects a collaborator who is not the owner", async ({
    trpc2,
    user,
    user2,
  }) => {
    const { id } = await prisma.shoppingList.create({
      data: {
        title: "shared",
        userId: user.id,
        collaboratorUsers: { create: { userId: user2.id } },
      },
    });

    await expect(
      trpc2.shoppingLists.updateShoppingListCollaborators({
        id,
        removeUserIds: [user2.id],
      }),
    ).rejects.toThrow("Shopping list not found or you do not own it");
  });

  test("rejects a blocked user and the owner", async ({
    trpc,
    user,
    user2,
  }) => {
    const { id } = await prisma.shoppingList.create({
      data: { title: "mine", userId: user.id },
    });
    await prisma.userBlock.create({
      data: { blockerUserId: user2.id, blockedUserId: user.id },
    });

    for (const userId of [user2.id, user.id]) {
      await expect(
        trpc.shoppingLists.updateShoppingListCollaborators({
          id,
          addUserIds: [userId],
        }),
      ).rejects.toThrow(
        "One or more of the collaborators you specified are not valid",
      );
    }
  });
});
