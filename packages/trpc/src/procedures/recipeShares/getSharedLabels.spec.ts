import { prisma } from "@recipesage/prisma";
import {
  labelFactory,
  recipeShareFactory,
} from "@recipesage/util/server/general";
import { shareWithFriend, test } from "../../testutils";

describe("getSharedLabels", () => {
  test("returns shared labels to the owner only, and says who also gets all recipes", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    const label = await prisma.label.create({ data: labelFactory(user.id) });
    await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user2.id,
      labelId: label.id,
      canEdit: true,
    });

    const [sharedLabel] = await trpc.recipeShares.getSharedLabels();
    expect(sharedLabel.labelId).toEqual(label.id);
    expect(sharedLabel.user.id).toEqual(user2.id);
    expect(sharedLabel.hasAllRecipes).toEqual(false);
    expect(sharedLabel.hasNotAcceptedFriendRequest).toEqual(false);

    await prisma.recipeShare.create({
      data: recipeShareFactory({
        ownerUserId: user.id,
        recipientUserId: user2.id,
      }),
    });

    const sharedLabels = await trpc.recipeShares.getSharedLabels();
    expect(sharedLabels).toHaveLength(1);
    expect(sharedLabels[0].hasAllRecipes).toEqual(true);
    expect(await trpc2.recipeShares.getSharedLabels()).toEqual([]);
  });
});
