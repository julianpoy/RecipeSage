import { prisma, RecipeShareType } from "@recipesage/prisma";
import { labelFactory, recipeFactory } from "@recipesage/util/server/general";
import {
  createFriendship,
  createLabelledRecipe,
  createLegacyRecipe,
  createUser,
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
  return recipeShares.map(({ type, recipeId, labelId, accessLevel }) => ({
    type,
    targetId: recipeId ?? labelId,
    accessLevel,
  }));
};

describe("upsertRecipeShares", () => {
  describe("success", () => {
    test("creates each share with its own access level", async ({
      trpc,
      user,
      user2,
    }) => {
      const user3 = await createUser();
      await createFriendship(user.id, user2.id);
      await createFriendship(user.id, user3.id);
      const recipe = await createLegacyRecipe(user.id);
      const { label } = await createLabelledRecipe(user.id);
      const labelTarget = { type: RecipeShareType.LABEL, labelId: label.id };
      const recipeTarget = {
        type: RecipeShareType.RECIPE,
        recipeId: recipe.id,
      };

      await trpc.recipeShares.upsertRecipeShares({
        shares: [
          {
            recipientUserId: user2.id,
            target: labelTarget,
            accessLevel: "VIEWER",
          },
          {
            recipientUserId: user2.id,
            target: recipeTarget,
            accessLevel: "EDITOR",
          },
          {
            recipientUserId: user3.id,
            target: allRecipes,
            accessLevel: "EDITOR",
          },
        ],
      });

      expect(await getShares(user.id, user2.id)).toEqual([
        { type: "LABEL", targetId: label.id, accessLevel: "VIEWER" },
        { type: "RECIPE", targetId: recipe.id, accessLevel: "EDITOR" },
      ]);
      expect(await getShares(user.id, user3.id)).toEqual([
        { type: "ALL_RECIPES", targetId: null, accessLevel: "EDITOR" },
      ]);

      await prisma.user.delete({ where: { id: user3.id } });
    });

    test("changes only the access levels of the shares that are passed", async ({
      trpc,
      user,
      user2,
    }) => {
      await createFriendship(user.id, user2.id);
      const { label, recipe } = await createLabelledRecipe(user.id);
      const targets = [
        allRecipes,
        { type: RecipeShareType.LABEL, labelId: label.id },
        { type: RecipeShareType.RECIPE, recipeId: recipe.id },
      ];
      const upsert = (accessLevels: ("VIEWER" | "EDITOR" | undefined)[]) =>
        trpc.recipeShares.upsertRecipeShares({
          shares: accessLevels.flatMap((accessLevel, idx) =>
            accessLevel
              ? [
                  {
                    recipientUserId: user2.id,
                    target: targets[idx],
                    accessLevel,
                  },
                ]
              : [],
          ),
        });
      const getAccessLevels = async () =>
        (await getShares(user.id, user2.id)).map((share) => share.accessLevel);

      await upsert(["VIEWER", "EDITOR", "EDITOR"]);
      expect(await getAccessLevels()).toEqual(["VIEWER", "EDITOR", "EDITOR"]);

      await upsert(["EDITOR", undefined, "VIEWER"]);
      expect(await getAccessLevels()).toEqual(["EDITOR", "EDITOR", "VIEWER"]);
    });

    test("does not mark the shared recipes for sync", async ({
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

      await trpc.recipeShares.upsertRecipeShares({
        shares: [
          {
            recipientUserId: user2.id,
            target: allRecipes,
            accessLevel: "EDITOR",
          },
        ],
      });

      expect(await getRecipeIdsWithChangedSyncUpdatedAt(trpc2)).toEqual([]);
    });

    test("gives a waiting friend access only after they accept the request", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      await trpc.users.createFriendshipV2({ friendId: user2.id });
      await trpc.recipeShares.upsertRecipeShares({
        shares: [
          {
            recipientUserId: user2.id,
            target: allRecipes,
            accessLevel: "EDITOR",
          },
        ],
      });
      const getAccessLevel = async () =>
        (await trpc2.recipes.getRecipe({ id: recipe.id })).accessLevel;

      expect(await getAccessLevel()).toEqual("PUBLIC");
      expect(await trpc2.recipes.getSyncRecipesManifestV1()).toEqual([]);
      await expect(
        trpc2.recipes.updateRecipe({ id: recipe.id, rating: 3 }),
      ).rejects.toThrow("This recipe is not shared with you");

      await trpc2.users.createFriendshipV2({ friendId: user.id });
      expect(await getAccessLevel()).toEqual("EDITOR");
    });

    test("gives nothing to a friend who declined the request, also when they become friends later", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      await trpc.users.createFriendshipV2({ friendId: user2.id });
      await trpc.recipeShares.upsertRecipeShares({
        shares: [
          {
            recipientUserId: user2.id,
            target: allRecipes,
            accessLevel: "VIEWER",
          },
        ],
      });

      await trpc2.users.deleteFriendship({ friendId: user.id });
      await createFriendship(user.id, user2.id);

      const { accessLevel } = await trpc2.recipes.getRecipe({ id: recipe.id });
      expect(accessLevel).toEqual("PUBLIC");
      expect(await getShares(user.id, user2.id)).toEqual([]);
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
        trpc.recipeShares.upsertRecipeShares({
          shares: [
            {
              recipientUserId: user2.id,
              target: allRecipes,
              accessLevel: "VIEWER",
            },
          ],
        });

      await expect(share()).rejects.toThrow(
        "You can only share recipes with your friends",
      );
      await trpc2.users.createFriendshipV2({ friendId: user.id });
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
        accessLevel: "EDITOR",
      });
      const share = (
        target:
          | { type: "RECIPE"; recipeId: string }
          | { type: "LABEL"; labelId: string },
      ) =>
        trpc.recipeShares.upsertRecipeShares({
          shares: [
            { recipientUserId: user2.id, target, accessLevel: "VIEWER" },
          ],
        });

      await expect(
        share({ type: "RECIPE", recipeId: recipe.id }),
      ).rejects.toThrow("You can only share your own recipes");
      await expect(share({ type: "LABEL", labelId: label.id })).rejects.toThrow(
        "Label not found",
      );
      expect(
        await prisma.recipeShare.count({ where: { ownerUserId: user.id } }),
      ).toEqual(0);
    });
  });
});
