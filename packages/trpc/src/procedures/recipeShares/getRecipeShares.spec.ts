import {
  createFriendship,
  createUser,
  shareWithFriend,
  test,
} from "../../testutils";
import { prisma } from "@recipesage/prisma";
import { recipeShareFactory } from "@recipesage/util/server/general";

describe("getRecipeShares", () => {
  test("returns the shares between the caller and one other user", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    const user3 = await createUser();
    await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user3.id,
    });
    const recipeShare = await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user2.id,
    });

    const own = await trpc.recipeShares.getRecipeShares({ userId: user2.id });
    const other = await trpc2.recipeShares.getRecipeShares({ userId: user.id });
    const unrelated = await trpc2.recipeShares.getRecipeShares({
      userId: user3.id,
    });

    expect(own.sharedByMe.map((share) => share.id)).toEqual([recipeShare.id]);
    expect(own.sharedWithMe).toEqual([]);
    expect(other.sharedByMe).toEqual([]);
    expect(other.sharedWithMe.map((share) => share.id)).toEqual([
      recipeShare.id,
    ]);
    expect(unrelated).toEqual({ sharedByMe: [], sharedWithMe: [] });

    await prisma.user.delete({ where: { id: user3.id } });
  });

  test("shows a waiting share to the owner only until the friendship is accepted", async ({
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
    const countShares = async () => {
      const [own, other] = await Promise.all([
        trpc.recipeShares.getRecipeShares({ userId: user2.id }),
        trpc2.recipeShares.getRecipeShares({ userId: user.id }),
      ]);
      return [own.sharedByMe.length, other.sharedWithMe.length];
    };

    expect(await countShares()).toEqual([1, 0]);

    await trpc2.users.createFriendship({ friendId: user.id });
    expect(await countShares()).toEqual([1, 1]);
  });

  test("returns nothing between friends who share nothing", async ({
    trpc,
    user,
    user2,
  }) => {
    await createFriendship(user.id, user2.id);

    expect(
      await trpc.recipeShares.getRecipeShares({ userId: user2.id }),
    ).toEqual({ sharedByMe: [], sharedWithMe: [] });
  });
});
