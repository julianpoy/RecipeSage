import { prisma } from "@recipesage/prisma";
import {
  friendshipFactory,
  profileItemFactory,
} from "@recipesage/util/server/general";
import {
  createLegacyRecipe,
  enableProfileForUser,
  legacyRecipeDate,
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
      await prisma.profileItem.create({
        data: profileItemFactory({
          userId: user2.id,
          type: "all-recipes",
          visibility: "friends-only",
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

    test("does not return recipes of users who are not friends", async ({
      trpc,
      user2,
    }) => {
      await createLegacyRecipe(user2.id);

      expect(await trpc.recipes.getSyncRecipesManifestV1()).toEqual([]);
    });
  });
});
