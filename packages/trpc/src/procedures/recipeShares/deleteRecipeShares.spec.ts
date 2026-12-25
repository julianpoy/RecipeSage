import { prisma } from "@recipesage/prisma";
import {
  profileItemFactory,
  recipeShareFactory,
} from "@recipesage/util/server/general";
import {
  addPersonalRecipeData,
  countPersonalRecipeData,
  createCaller,
  createLabelledRecipe,
  createLegacyRecipe,
  createSession,
  createUser,
  getRecipeIdsWithChangedSyncUpdatedAt,
  shareWithFriend,
  test,
} from "../../testutils";

describe("deleteRecipeShares", () => {
  describe("success", () => {
    test("hides but keeps the friend's personal data", async ({
      trpc,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      const { id } = await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
        recipeId: recipe.id,
      });
      await addPersonalRecipeData(user2.id, recipe.id);

      await trpc.recipeShares.deleteRecipeShares({ ids: [id] });

      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(2);
    });

    test("removes an older app's friends-only item when its owner ends the last share", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const user3 = await createUser();
      const recipe = await createLegacyRecipe(user.id);
      const createItem = () =>
        prisma.profileItem.create({
          data: {
            ...profileItemFactory({
              userId: user.id,
              type: "recipe",
              visibility: "friends-only",
            }),
            recipeId: recipe.id,
          },
        });
      const shareWith = (recipientUserId: string) =>
        shareWithFriend({
          ownerUserId: user.id,
          recipientUserId,
          recipeId: recipe.id,
        });
      const countItems = () =>
        prisma.profileItem.count({ where: { userId: user.id } });
      await createItem();
      const first = await shareWith(user2.id);
      const second = await shareWith(user3.id);

      await trpc.recipeShares.deleteRecipeShares({ ids: [first.id] });
      expect(await countItems()).toEqual(1);
      await trpc.recipeShares.deleteRecipeShares({ ids: [second.id] });
      expect(await countItems()).toEqual(0);

      await createItem();
      const third = await prisma.recipeShare.create({
        data: recipeShareFactory({
          ownerUserId: user.id,
          recipientUserId: user2.id,
          recipeId: recipe.id,
        }),
      });
      await trpc2.recipeShares.deleteRecipeShares({ ids: [third.id] });
      expect(await countItems()).toEqual(1);

      await prisma.user.delete({ where: { id: user3.id } });
    });

    test("ends all recipes and a smaller share at once", async ({
      trpc2,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      const { label, recipe: labelledRecipe } = await createLabelledRecipe(
        user.id,
      );
      const allShare = await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
      });
      const labelShare = await prisma.recipeShare.create({
        data: recipeShareFactory({
          ownerUserId: user.id,
          recipientUserId: user2.id,
          labelId: label.id,
          canEdit: true,
        }),
      });
      await addPersonalRecipeData(user2.id, recipe.id);
      await addPersonalRecipeData(user2.id, labelledRecipe.id);

      await trpc2.recipeShares.deleteRecipeShares({
        ids: [allShare.id, labelShare.id],
      });

      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(2);
      expect(
        await countPersonalRecipeData(user2.id, labelledRecipe.id),
      ).toEqual(2);
    });

    test("keeps personal data and marks the recipe when another share still includes it", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      await createLegacyRecipe(user.id);
      const { label, recipe } = await createLabelledRecipe(user.id);
      await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
      });
      const labelShare = await prisma.recipeShare.create({
        data: recipeShareFactory({
          ownerUserId: user.id,
          recipientUserId: user2.id,
          labelId: label.id,
          canEdit: true,
        }),
      });
      await addPersonalRecipeData(user2.id, recipe.id);

      await trpc.recipeShares.deleteRecipeShares({ ids: [labelShare.id] });

      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(2);
      expect(await getRecipeIdsWithChangedSyncUpdatedAt(trpc2)).toEqual([
        recipe.id,
      ]);
    });
  });

  describe("error", () => {
    test("throws for a third person and for a share that does not exist", async ({
      trpc,
      user,
      user2,
    }) => {
      const user3 = await createUser();
      const session = await createSession(user3.id);
      const { id } = await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
      });

      await expect(
        createCaller({
          session,
          language: "",
          ip: null,
        }).recipeShares.deleteRecipeShares({ ids: [id] }),
      ).rejects.toThrow("Share not found");
      await expect(
        trpc.recipeShares.deleteRecipeShares({
          ids: ["00000000-0c70-4718-aacc-05add19096b5"],
        }),
      ).rejects.toThrow("Share not found");
      expect(await prisma.recipeShare.count({ where: { id } })).toEqual(1);

      await prisma.user.delete({ where: { id: user3.id } });
    });
  });
});
