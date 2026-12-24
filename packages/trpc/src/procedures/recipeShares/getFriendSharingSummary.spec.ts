import { prisma } from "@recipesage/prisma";
import { recipeShareFactory } from "@recipesage/util/server/general";
import { createLegacyRecipe, shareWithFriend, test } from "../../testutils";

describe("getFriendSharingSummary", () => {
  test("lists each user once for each direction", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    const recipe = await createLegacyRecipe(user.id);
    await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user2.id,
    });
    await prisma.recipeShare.create({
      data: recipeShareFactory({
        ownerUserId: user.id,
        recipientUserId: user2.id,
        recipeId: recipe.id,
        canEdit: true,
      }),
    });

    expect(await trpc.recipeShares.getFriendSharingSummary()).toEqual({
      sharedByMeUserIds: [user2.id],
      sharedWithMeUserIds: [],
      allRecipesSharedByMe: [{ userId: user2.id, canEdit: false }],
    });
    expect(await trpc2.recipeShares.getFriendSharingSummary()).toEqual({
      sharedByMeUserIds: [],
      sharedWithMeUserIds: [user.id],
      allRecipesSharedByMe: [],
    });
  });

  test("does not show a waiting share to the recipient", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    await trpc.users.createFriendship({ friendId: user2.id });
    await prisma.recipeShare.create({
      data: recipeShareFactory({
        ownerUserId: user.id,
        recipientUserId: user2.id,
      }),
    });

    const own = await trpc.recipeShares.getFriendSharingSummary();
    const other = await trpc2.recipeShares.getFriendSharingSummary();

    expect(own.sharedByMeUserIds).toEqual([user2.id]);
    expect(other.sharedWithMeUserIds).toEqual([]);
  });
});
