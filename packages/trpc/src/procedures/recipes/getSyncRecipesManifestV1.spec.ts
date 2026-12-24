import { prisma } from "@recipesage/prisma";
import {
  friendshipFactory,
  recipeFactory,
  recipeShareFactory,
} from "@recipesage/util/server/general";
import {
  createLegacyRecipe,
  enableProfileForUser,
  legacyRecipeDate,
  shareWithFriend,
  test,
} from "../../testutils";

describe("getSyncRecipesManifestV1", () => {
  describe("success", () => {
    test("returns the caller's recipes and the recipes friends share", async ({
      trpc,
      user,
      user2,
    }) => {
      await prisma.friendship.createMany({
        data: friendshipFactory(user.id, user2.id),
      });
      await enableProfileForUser(user2.id);
      await prisma.recipeShare.create({
        data: recipeShareFactory({
          ownerUserId: user2.id,
          recipientUserId: user.id,
        }),
      });
      const recipe = await createLegacyRecipe(user.id);
      const friendRecipe = await createLegacyRecipe(user2.id);

      const manifest = await trpc.recipes.getSyncRecipesManifestV1();

      expect(new Map(manifest)).toEqual(
        new Map([
          [recipe.id, legacyRecipeDate.getTime()],
          [friendRecipe.id, legacyRecipeDate.getTime()],
        ]),
      );
    });

    test("returns the time of a change that did not set syncUpdatedAt", async ({
      trpc,
      user,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      const updatedAt = new Date("2026-02-02");
      await prisma.recipe.update({
        where: { id: recipe.id },
        data: { updatedAt, syncUpdatedAt: legacyRecipeDate },
      });

      expect(await trpc.recipes.getSyncRecipesManifestV1()).toEqual([
        [recipe.id, updatedAt.getTime()],
      ]);
      const [synced] = await trpc.recipes.getRecipesByIds({ ids: [recipe.id] });
      expect(synced.syncUpdatedAt).toEqual(updatedAt);
    });

    test("does not return the inbox of friends", async ({
      trpc,
      user,
      user2,
    }) => {
      await shareWithFriend({
        ownerUserId: user2.id,
        recipientUserId: user.id,
      });
      const [ownInboxRecipe] = await Promise.all(
        [user.id, user2.id].map((userId) =>
          prisma.recipe.create({
            data: { ...recipeFactory(userId), folder: "inbox" },
          }),
        ),
      );

      const manifest = await trpc.recipes.getSyncRecipesManifestV1();

      expect(manifest.map(([recipeId]) => recipeId)).toEqual([
        ownInboxRecipe.id,
      ]);
    });

    test("does not return recipes of users who are not friends", async ({
      trpc,
      user2,
    }) => {
      await createLegacyRecipe(user2.id);

      expect(await trpc.recipes.getSyncRecipesManifestV1()).toEqual([]);
    });
  });
});
