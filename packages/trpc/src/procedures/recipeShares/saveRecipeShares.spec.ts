import { prisma, RecipeShareType } from "@recipesage/prisma";
import { labelFactory, recipeFactory } from "@recipesage/util/server/general";
import {
  addPersonalRecipeData,
  countPersonalRecipeData,
  createFriendship,
  createLabelledRecipe,
  createLegacyRecipe,
  createUser,
  enableProfileForUser,
  getRecipeIdsWithChangedSyncUpdatedAt,
  shareWithFriend,
  test,
} from "../../testutils";

const allRecipes = { type: RecipeShareType.ALL_RECIPES };

const getShares = async (ownerUserId: string, recipientUserId: string) => {
  const recipeShares = await prisma.recipeShare.findMany({
    where: { ownerUserId, recipientUserId },
    orderBy: { type: "asc" },
  });
  return recipeShares.map(({ type, recipeId, labelId, canEdit }) => ({
    type,
    targetId: recipeId ?? labelId,
    canEdit,
  }));
};

describe("saveRecipeShares", () => {
  describe("success", () => {
    test("shares several recipes and labels with several friends at once", async ({
      trpc,
      user,
      user2,
    }) => {
      const user3 = await createUser();
      await createFriendship(user.id, user2.id);
      await createFriendship(user.id, user3.id);
      const recipe = await createLegacyRecipe(user.id);
      const { label } = await createLabelledRecipe(user.id);

      await trpc.recipeShares.saveRecipeShares({
        recipientUserIds: [user2.id, user3.id, user2.id],
        targets: [
          { type: RecipeShareType.LABEL, labelId: label.id },
          { type: RecipeShareType.RECIPE, recipeId: recipe.id },
          { type: RecipeShareType.RECIPE, recipeId: recipe.id },
        ],
        canEdit: false,
      });

      for (const recipient of [user2, user3]) {
        expect(await getShares(user.id, recipient.id)).toEqual([
          { type: "LABEL", targetId: label.id, canEdit: false },
          { type: "RECIPE", targetId: recipe.id, canEdit: false },
        ]);
      }

      await prisma.user.delete({ where: { id: user3.id } });
    });

    test("changes the rights of an existing share", async ({
      trpc,
      user,
      user2,
    }) => {
      await createFriendship(user.id, user2.id);

      for (const canEdit of [false, true]) {
        await trpc.recipeShares.saveRecipeShares({
          recipientUserIds: [user2.id],
          targets: [allRecipes],
          canEdit,
        });
      }

      expect(await getShares(user.id, user2.id)).toEqual([
        { type: "ALL_RECIPES", targetId: null, canEdit: true },
      ]);
    });

    test("keeps shares that allow editing when asked to", async ({
      trpc,
      user,
      user2,
    }) => {
      await createFriendship(user.id, user2.id);
      const [editable, viewable] = await prisma.recipe.createManyAndReturn({
        data: [recipeFactory(user.id), recipeFactory(user.id)],
      });
      const share = (
        recipeIds: string[],
        canEdit: boolean,
        keepEditAccess?: boolean,
      ) =>
        trpc.recipeShares.saveRecipeShares({
          recipientUserIds: [user2.id],
          targets: recipeIds.map((recipeId) => ({ type: "RECIPE", recipeId })),
          canEdit,
          keepEditAccess,
        });

      await share([editable.id], true);
      await share([editable.id, viewable.id], false, true);

      expect(await getShares(user.id, user2.id)).toEqual(
        expect.arrayContaining([
          { type: "RECIPE", targetId: editable.id, canEdit: true },
          { type: "RECIPE", targetId: viewable.id, canEdit: false },
        ]),
      );

      await trpc.recipeShares.saveRecipeShares({
        recipientUserIds: [user2.id],
        targets: [allRecipes],
        canEdit: false,
      });
      await share([editable.id], false, true);

      expect(await getShares(user.id, user2.id)).toEqual(
        expect.arrayContaining([
          { type: "ALL_RECIPES", targetId: null, canEdit: false },
          { type: "RECIPE", targetId: editable.id, canEdit: true },
        ]),
      );
    });

    test("replaces smaller shares that add nothing to all recipes", async ({
      trpc,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      const { label } = await createLabelledRecipe(user.id);
      await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
        recipeId: recipe.id,
      });
      await trpc.recipeShares.saveRecipeShares({
        recipientUserIds: [user2.id],
        targets: [{ type: RecipeShareType.LABEL, labelId: label.id }],
        canEdit: true,
      });

      const shareAll = (canEdit: boolean) =>
        trpc.recipeShares.saveRecipeShares({
          recipientUserIds: [user2.id],
          targets: [allRecipes],
          canEdit,
        });

      await shareAll(false);
      expect(await getShares(user.id, user2.id)).toEqual([
        { type: "ALL_RECIPES", targetId: null, canEdit: false },
        { type: "LABEL", targetId: label.id, canEdit: true },
      ]);

      await shareAll(true);
      expect(await getShares(user.id, user2.id)).toEqual([
        { type: "ALL_RECIPES", targetId: null, canEdit: true },
      ]);
    });

    test("adds a smaller share under all recipes only when it gives more rights", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      const { label, recipe: labelledRecipe } = await createLabelledRecipe(
        user.id,
      );
      await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
      });
      const shareLabel = (canEdit: boolean) =>
        trpc.recipeShares.saveRecipeShares({
          recipientUserIds: [user2.id],
          targets: [{ type: RecipeShareType.LABEL, labelId: label.id }],
          canEdit,
        });
      const getAccessLevels = async () => {
        const recipes = await trpc2.recipes.getRecipesByIds({
          ids: [recipe.id, labelledRecipe.id],
        });
        return Object.fromEntries(
          recipes.map(({ id, accessLevel }) => [id, accessLevel]),
        );
      };

      await shareLabel(false);
      expect(await getShares(user.id, user2.id)).toHaveLength(1);

      await shareLabel(true);
      expect(await getShares(user.id, user2.id)).toHaveLength(2);
      expect(await getAccessLevels()).toEqual({
        [recipe.id]: "viewer",
        [labelledRecipe.id]: "editor",
      });

      await shareLabel(false);
      expect(await getShares(user.id, user2.id)).toHaveLength(1);
      expect(await getAccessLevels()).toEqual({
        [recipe.id]: "viewer",
        [labelledRecipe.id]: "viewer",
      });
    });

    test("gives a waiting friend access only after they accept the request", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      await trpc.users.createFriendship({ friendId: user2.id });
      await trpc.recipeShares.saveRecipeShares({
        recipientUserIds: [user2.id],
        targets: [allRecipes],
        canEdit: true,
      });
      const getAccessLevel = async () =>
        (await trpc2.recipes.getRecipe({ id: recipe.id })).accessLevel;

      expect(await getAccessLevel()).toEqual("none");
      expect(await trpc2.recipes.getSyncRecipesManifestV1()).toEqual([]);
      await expect(
        trpc2.recipes.updateRecipe({ id: recipe.id, rating: 3 }),
      ).rejects.toThrow("Recipe not found");

      await trpc2.users.createFriendship({ friendId: user.id });
      expect(await getAccessLevel()).toEqual("editor");
    });

    test("gives nothing to a friend who declined the request, also when they become friends later", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      await trpc.users.createFriendship({ friendId: user2.id });
      await trpc.recipeShares.saveRecipeShares({
        recipientUserIds: [user2.id],
        targets: [allRecipes],
        canEdit: false,
      });

      await trpc2.users.deleteFriendship({ friendId: user.id });
      await createFriendship(user.id, user2.id);

      const { accessLevel } = await trpc2.recipes.getRecipe({ id: recipe.id });
      expect(accessLevel).toEqual("none");
      expect(await getShares(user.id, user2.id)).toEqual([]);
    });

    test("keeps the friend's personal data when all recipes replace a smaller share", async ({
      trpc,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
        recipeId: recipe.id,
      });
      await addPersonalRecipeData(user2.id, recipe.id);

      await trpc.recipeShares.saveRecipeShares({
        recipientUserIds: [user2.id],
        targets: [allRecipes],
        canEdit: false,
      });

      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(2);
    });
  });

  describe("sync", () => {
    test("marks only recipes that the friend already could see", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const [publicRecipe] = await Promise.all([
        createLegacyRecipe(user.id),
        createLegacyRecipe(user.id),
      ]);
      await enableProfileForUser(user.id);
      await prisma.profileItem.create({
        data: {
          userId: user.id,
          recipeId: publicRecipe.id,
          title: "Public",
          type: "recipe",
          visibility: "public",
          order: 0,
        },
      });
      await createFriendship(user.id, user2.id);

      await trpc.recipeShares.saveRecipeShares({
        recipientUserIds: [user2.id],
        targets: [allRecipes],
        canEdit: false,
      });

      expect(await getRecipeIdsWithChangedSyncUpdatedAt(trpc2)).toEqual([
        publicRecipe.id,
      ]);
    });

    test("marks the recipes whose rights change", async ({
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

      await trpc.recipeShares.saveRecipeShares({
        recipientUserIds: [user2.id],
        targets: [{ type: RecipeShareType.LABEL, labelId: label.id }],
        canEdit: true,
      });

      expect(await getRecipeIdsWithChangedSyncUpdatedAt(trpc2)).toEqual([
        recipe.id,
      ]);
    });

    test("marks nothing when a share stays the same", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      await createLegacyRecipe(user.id);
      await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
      });

      await trpc.recipeShares.saveRecipeShares({
        recipientUserIds: [user2.id],
        targets: [allRecipes],
        canEdit: false,
      });

      expect(await getRecipeIdsWithChangedSyncUpdatedAt(trpc2)).toEqual([]);
    });
  });

  describe("error", () => {
    test("rejects a user who is not a friend, or who sent a request that is not accepted", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const share = () =>
        trpc.recipeShares.saveRecipeShares({
          recipientUserIds: [user2.id],
          targets: [allRecipes],
          canEdit: false,
        });

      await expect(share()).rejects.toThrow(
        "You can only share recipes with your friends",
      );
      await trpc2.users.createFriendship({ friendId: user.id });
      await expect(share()).rejects.toThrow(
        "You can only share recipes with your friends",
      );
    });

    test("rejects a recipe or a label that a friend owns", async ({
      trpc,
      user,
      user2,
    }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user2.id),
      });
      const label = await prisma.label.create({ data: labelFactory(user2.id) });
      await shareWithFriend({
        ownerUserId: user2.id,
        recipientUserId: user.id,
        canEdit: true,
      });

      await expect(
        trpc.recipeShares.saveRecipeShares({
          recipientUserIds: [user2.id],
          targets: [{ type: RecipeShareType.RECIPE, recipeId: recipe.id }],
          canEdit: false,
        }),
      ).rejects.toThrow("Recipe not found");
      await expect(
        trpc.recipeShares.saveRecipeShares({
          recipientUserIds: [user2.id],
          targets: [{ type: RecipeShareType.LABEL, labelId: label.id }],
          canEdit: false,
        }),
      ).rejects.toThrow("Label not found");
    });
  });
});
