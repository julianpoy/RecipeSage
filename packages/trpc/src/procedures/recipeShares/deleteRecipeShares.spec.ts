import { prisma } from "@recipesage/prisma";
import {
  deleteRecipeSharesAndUnlinkItems,
  lockRecipesAndGetAccess,
} from "@recipesage/util/server/db";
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
  createMealPlanItem,
  createSession,
  createUser,
  getMealPlanItemRecipeId,
  getRecipeIdsWithChangedSyncUpdatedAt,
  shareWithFriend,
  test,
} from "../../testutils";

const waitForLock = () => new Promise((resolve) => setTimeout(resolve, 500));

describe("deleteRecipeShares", () => {
  describe("success", () => {
    test("keeps the friend's personal data hidden and their meal plan item as text", async ({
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
      const mealPlanItem = await createMealPlanItem(user2.id, recipe.id);

      await trpc.recipeShares.deleteRecipeShares({ ids: [id] });

      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(2);
      expect(
        await prisma.mealPlanItem.findUniqueOrThrow({
          where: { id: mealPlanItem.id },
        }),
      ).toMatchObject({ recipeId: null, title: "Tuesday dinner" });
    });

    test("keeps meal plan items of recipes that were never in the share", async ({
      trpc,
      user,
      user2,
    }) => {
      const shared = await createLegacyRecipe(user.id);
      const neverShared = await createLegacyRecipe(user.id);
      const { id } = await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
        recipeId: shared.id,
      });
      const mealPlanItem = await createMealPlanItem(user2.id, neverShared.id);

      await trpc.recipeShares.deleteRecipeShares({ ids: [id] });

      expect(await getMealPlanItemRecipeId(mealPlanItem.id)).toEqual(
        neverShared.id,
      );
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

  describe("at the same time as a friend's save", () => {
    test("rejects a friend's save that waited until the share ended", async ({
      trpc2,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      const { id } = await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
      });

      const { saves } = await prisma.$transaction(async (tx) => {
        await deleteRecipeSharesAndUnlinkItems({ id }, tx);
        const saves = Promise.allSettled([
          trpc2.recipes.updateRecipe({ id: recipe.id, rating: 4 }),
          trpc2.labels.upsertLabel({
            title: "mine",
            addToRecipeIds: [recipe.id],
          }),
        ]);
        await waitForLock();
        return { saves };
      });

      expect((await saves).map(({ status }) => status)).toEqual([
        "rejected",
        "rejected",
      ]);
      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(0);
    });

    test("keeps personal data that a friend saved while the share ended", async ({
      trpc,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      const { id } = await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
      });

      const { deletion } = await prisma.$transaction(async (tx) => {
        await lockRecipesAndGetAccess(
          { userId: user2.id, recipeIds: [recipe.id] },
          tx,
        );
        const deletion = trpc.recipeShares.deleteRecipeShares({ ids: [id] });
        await waitForLock();
        await tx.recipePersonalDetails.create({
          data: { userId: user2.id, recipeId: recipe.id, rating: 4 },
        });
        return { deletion };
      });
      await deletion;

      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(1);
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
