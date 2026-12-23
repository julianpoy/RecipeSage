import { shareWithFriend, test } from "../../testutils";

describe("getRecipeShares", () => {
  test("returns shares to the owner and the recipient only", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    const recipeShare = await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user2.id,
    });

    const own = await trpc.recipeShares.getRecipeShares();
    const other = await trpc2.recipeShares.getRecipeShares();

    expect(own.sharedByMe.map((share) => share.id)).toEqual([recipeShare.id]);
    expect(own.sharedWithMe).toEqual([]);
    expect(other.sharedByMe).toEqual([]);
    expect(other.sharedWithMe.map((share) => share.id)).toEqual([
      recipeShare.id,
    ]);
  });
});
