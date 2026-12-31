import {
  anonymousTrpc,
  createCaller,
  createFriendship,
  createLabelledRecipe,
  createOlderAppCaller,
  createSession,
  createUser,
  test,
} from "../../testutils";
import { prisma } from "@recipesage/prisma";

describe("friends-only profile items of older apps", () => {
  test("give friends view access in both apps and are never public", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    const { label, recipe } = await createLabelledRecipe(user.id);
    await createFriendship(user.id, user2.id);

    await trpc.users.updateMyProfile({
      enableProfile: true,
      profileItems: [
        {
          title: "For friends",
          type: "label",
          labelId: label.id,
          visibility: "friends-only",
        },
      ],
    });

    const { accessLevel } = await trpc2.recipes.getRecipe({ id: recipe.id });
    expect(accessLevel).toEqual("VIEWER");
    const { sharedWithMe } = await trpc2.recipeShares.getRecipeShares({});
    expect(sharedWithMe.map((share) => share.label?.id)).toEqual([label.id]);
    expect(
      await trpc2.users.getVisibleUserProfileItems({ userId: user.id }),
    ).toMatchObject([{ title: "For friends", visibility: "friends-only" }]);

    for (const caller of [trpc, trpc2, anonymousTrpc]) {
      expect(
        await caller.users.getPublicUserProfileItems({ userId: user.id }),
      ).toEqual([]);
    }
    const publicRecipes = await anonymousTrpc.recipes.getRecipes({
      userIds: [user.id],
      folder: "main",
      orderBy: "title",
      orderDirection: "asc",
      offset: 0,
      limit: 10,
    });
    expect(publicRecipes.totalCount).toEqual(0);
  });

  test("are shared when someone accepts a request that an older app sent", async ({
    session,
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    const user3 = await createUser();
    await trpc.users.updateMyProfile({
      enableProfile: true,
      profileItems: [
        { title: "All", type: "all-recipes", visibility: "friends-only" },
      ],
    });

    await createOlderAppCaller(session).users.createFriendship({
      friendId: user2.id,
    });
    await trpc.users.createFriendship({ friendId: user3.id });
    expect(
      await prisma.recipeShare.count({ where: { ownerUserId: user.id } }),
    ).toEqual(0);

    const trpc3 = createCaller({
      session: await createSession(user3.id),
      language: "",
      ip: null,
      appVersion: "development",
    });
    for (const caller of [trpc2, trpc3]) {
      await caller.users.createFriendship({ friendId: user.id });
    }

    const recipeShares = await prisma.recipeShare.findMany({
      where: { ownerUserId: user.id },
    });
    expect(recipeShares).toMatchObject([
      { recipientUserId: user2.id, accessLevel: "VIEWER" },
    ]);

    await prisma.user.delete({ where: { id: user3.id } });
  });
});
