import { prisma, RecipeShareType } from "@recipesage/prisma";
import { recipeShareFactory } from "@recipesage/util/server/general";
import {
  createLabelledRecipe,
  createLegacyRecipe,
  shareWithFriend,
  test,
} from "../../testutils";

describe("getRecipeShareRecipients", () => {
  describe("success", () => {
    test("returns a person once, with every share that covers the recipe", async ({
      trpc,
      user,
      user2,
    }) => {
      const { label, recipe } = await createLabelledRecipe(user.id);
      const otherRecipe = await createLegacyRecipe(user.id);
      const allShare = await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
      });
      const [labelShare, recipeShare] = await Promise.all(
        [{ labelId: label.id, canEdit: true }, { recipeId: recipe.id }].map(
          (target) =>
            prisma.recipeShare.create({
              data: recipeShareFactory({
                ownerUserId: user.id,
                recipientUserId: user2.id,
                ...target,
              }),
            }),
        ),
      );

      const [forRecipe, forLabel, forOtherRecipe] = await Promise.all([
        trpc.recipeShares.getRecipeShareRecipients({ recipeId: recipe.id }),
        trpc.recipeShares.getRecipeShareRecipients({ labelId: label.id }),
        trpc.recipeShares.getRecipeShareRecipients({
          recipeId: otherRecipe.id,
        }),
      ]);

      expect(forRecipe).toHaveLength(1);
      expect(forRecipe[0]).toMatchObject({
        user: { id: user2.id },
        canEdit: true,
        hasNotAcceptedFriendRequest: false,
        shares: [
          { id: allShare.id, type: RecipeShareType.ALL_RECIPES, label: null },
          { id: labelShare.id, label: { id: label.id, title: label.title } },
          { id: recipeShare.id, type: RecipeShareType.RECIPE, label: null },
        ],
      });
      expect(forLabel[0].shares.map((share) => share.id)).toEqual([
        allShare.id,
        labelShare.id,
      ]);
      expect(forOtherRecipe[0].canEdit).toEqual(false);
      expect(forOtherRecipe[0].shares.map((share) => share.id)).toEqual([
        allShare.id,
      ]);
    });

    test("says when the friend request is not accepted yet", async ({
      trpc,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      await trpc.users.createFriendship({ friendId: user2.id });
      await prisma.recipeShare.create({
        data: recipeShareFactory({
          ownerUserId: user.id,
          recipientUserId: user2.id,
        }),
      });

      const [recipient] = await trpc.recipeShares.getRecipeShareRecipients({
        recipeId: recipe.id,
      });

      expect(recipient.hasNotAcceptedFriendRequest).toEqual(true);
    });

    test("returns nothing for recipes and labels of other people", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const { label, recipe } = await createLabelledRecipe(user.id);
      await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
      });
      const { label: friendLabel } = await createLabelledRecipe(user2.id);
      await prisma.recipeLabel.create({
        data: { recipeId: recipe.id, labelId: friendLabel.id },
      });
      await prisma.recipeShare.create({
        data: recipeShareFactory({
          ownerUserId: user2.id,
          recipientUserId: user.id,
          labelId: friendLabel.id,
        }),
      });

      expect(
        await trpc2.recipeShares.getRecipeShareRecipients({
          recipeId: recipe.id,
        }),
      ).toEqual([]);
      expect(
        await trpc2.recipeShares.getRecipeShareRecipients({
          labelId: label.id,
        }),
      ).toEqual([]);
      expect(
        await trpc.recipeShares.getRecipeShareRecipients({
          labelId: friendLabel.id,
        }),
      ).toEqual([]);
    });
  });

  describe("error", () => {
    test("throws unless exactly one of the two ids is passed", async ({
      trpc,
    }) => {
      const id = "00000000-0c70-4718-aacc-05add19096b5";

      await expect(
        trpc.recipeShares.getRecipeShareRecipients({}),
      ).rejects.toThrow("Pass either a recipeId or a labelId");
      await expect(
        trpc.recipeShares.getRecipeShareRecipients({
          recipeId: id,
          labelId: id,
        }),
      ).rejects.toThrow("Pass either a recipeId or a labelId");
    });
  });
});
