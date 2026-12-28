import {
  createFriendship,
  createLabelledRecipe,
  createLegacyRecipe,
  createUser,
  shareWithFriend,
  test,
} from "../../testutils";
import { prisma, type RecipeShareSummary } from "@recipesage/prisma";
import { recipeShareFactory } from "@recipesage/util/server/general";

const toIds = (response: {
  sharedByMe: RecipeShareSummary[];
  sharedWithMe: RecipeShareSummary[];
}) => ({
  sharedByMe: response.sharedByMe.map((recipeShare) => recipeShare.id),
  sharedWithMe: response.sharedWithMe.map((recipeShare) => recipeShare.id),
});

describe("getRecipeShares", () => {
  test("returns the caller's shares in both directions, or only those with one user", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    const user3 = await createUser();
    const shareWithUser2 = await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user2.id,
    });
    const shareWithUser3 = await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user3.id,
    });
    const shareFromUser3 = await prisma.recipeShare.create({
      data: recipeShareFactory({
        ownerUserId: user3.id,
        recipientUserId: user.id,
      }),
    });

    expect(toIds(await trpc.recipeShares.getRecipeShares({}))).toEqual({
      sharedByMe: [shareWithUser2.id, shareWithUser3.id],
      sharedWithMe: [shareFromUser3.id],
    });
    expect(
      toIds(await trpc.recipeShares.getRecipeShares({ userId: user3.id })),
    ).toEqual({
      sharedByMe: [shareWithUser3.id],
      sharedWithMe: [shareFromUser3.id],
    });
    expect(
      toIds(await trpc2.recipeShares.getRecipeShares({ userId: user.id })),
    ).toEqual({ sharedByMe: [], sharedWithMe: [shareWithUser2.id] });
    expect(
      toIds(await trpc2.recipeShares.getRecipeShares({ userId: user3.id })),
    ).toEqual({ sharedByMe: [], sharedWithMe: [] });

    await prisma.user.delete({ where: { id: user3.id } });
  });

  test("returns only the shares of one type or one direction", async ({
    trpc,
    user,
    user2,
  }) => {
    const { label } = await createLabelledRecipe(user.id);
    await createFriendship(user.id, user2.id);
    const [allShare, labelShare, receivedShare] =
      await prisma.recipeShare.createManyAndReturn({
        data: [
          recipeShareFactory({
            ownerUserId: user.id,
            recipientUserId: user2.id,
          }),
          recipeShareFactory({
            ownerUserId: user.id,
            recipientUserId: user2.id,
            labelId: label.id,
          }),
          recipeShareFactory({
            ownerUserId: user2.id,
            recipientUserId: user.id,
          }),
        ],
      });
    const { getRecipeShares } = trpc.recipeShares;

    expect(toIds(await getRecipeShares({ type: "ALL_RECIPES" }))).toEqual({
      sharedByMe: [allShare.id],
      sharedWithMe: [receivedShare.id],
    });
    expect(toIds(await getRecipeShares({ direction: "sharedByMe" }))).toEqual({
      sharedByMe: [allShare.id, labelShare.id],
      sharedWithMe: [],
    });
    expect(toIds(await getRecipeShares({ direction: "sharedWithMe" }))).toEqual(
      { sharedByMe: [], sharedWithMe: [receivedShare.id] },
    );
    expect(
      toIds(
        await getRecipeShares({ type: "LABEL", direction: "sharedWithMe" }),
      ),
    ).toEqual({ sharedByMe: [], sharedWithMe: [] });
  });

  test("returns only the shares that include a recipe or a label", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    const { label, recipe } = await createLabelledRecipe(user.id);
    const otherRecipe = await createLegacyRecipe(user.id);
    await createFriendship(user.id, user2.id);
    const [allShare, labelShare, recipeShare] =
      await prisma.recipeShare.createManyAndReturn({
        data: [{}, { labelId: label.id }, { recipeId: recipe.id }].map(
          (target) =>
            recipeShareFactory({
              ownerUserId: user.id,
              recipientUserId: user2.id,
              ...target,
            }),
        ),
      });
    const { getRecipeShares } = trpc.recipeShares;

    const forRecipe = toIds(await getRecipeShares({ recipeId: recipe.id }));
    expect(forRecipe).toEqual({
      sharedByMe: [allShare.id, labelShare.id, recipeShare.id],
      sharedWithMe: [],
    });
    expect(toIds(await getRecipeShares({ labelId: label.id }))).toEqual({
      sharedByMe: [allShare.id, labelShare.id],
      sharedWithMe: [],
    });
    expect(toIds(await getRecipeShares({ recipeId: otherRecipe.id }))).toEqual({
      sharedByMe: [allShare.id],
      sharedWithMe: [],
    });
    expect(
      toIds(await trpc2.recipeShares.getRecipeShares({ recipeId: recipe.id })),
    ).toEqual({ sharedByMe: [], sharedWithMe: forRecipe.sharedByMe });
  });

  test("ignores a friend's label on the caller's recipe", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    const recipe = await createLegacyRecipe(user.id);
    const { label: friendLabel } = await createLabelledRecipe(user2.id);
    await prisma.recipeLabel.create({
      data: { recipeId: recipe.id, labelId: friendLabel.id },
    });
    await shareWithFriend({
      ownerUserId: user2.id,
      recipientUserId: user.id,
      labelId: friendLabel.id,
    });

    for (const caller of [trpc, trpc2]) {
      expect(
        await caller.recipeShares.getRecipeShares({ recipeId: recipe.id }),
      ).toEqual({ sharedByMe: [], sharedWithMe: [] });
    }
  });

  test("shows a share to the recipient only after they accept the friend request", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    await trpc.users.createFriendshipV2({ friendId: user2.id });
    await prisma.recipeShare.create({
      data: recipeShareFactory({
        ownerUserId: user.id,
        recipientUserId: user2.id,
      }),
    });
    const getShares = async () => {
      const [own, other] = await Promise.all([
        trpc.recipeShares.getRecipeShares({}),
        trpc2.recipeShares.getRecipeShares({}),
      ]);
      return {
        accepted: own.sharedByMe.map((share) => share.isFriendRequestAccepted),
        receivedCount: other.sharedWithMe.length,
      };
    };

    expect(await getShares()).toEqual({ accepted: [false], receivedCount: 0 });

    await trpc2.users.createFriendshipV2({ friendId: user.id });
    expect(await getShares()).toEqual({ accepted: [true], receivedCount: 1 });
  });
});
