import { prisma } from "@recipesage/prisma";
import {
  test,
  createLegacyRecipe,
  createLabelWithCleanTitle,
  getRecipeIdsWithChangedSyncUpdatedAt,
  expectLegacyUpdatedAt,
} from "../../testutils";

describe("mergeLabels", () => {
  describe("success", () => {
    test("moves the source label's recipes to the target label", async ({
      trpc,
      user,
    }) => {
      const sourceLabel = await createLabelWithCleanTitle(user.id);
      const targetLabel = await createLabelWithCleanTitle(user.id);
      const recipe = await createLegacyRecipe(user.id, [sourceLabel.id]);

      await trpc.labels.mergeLabels({
        sourceId: sourceLabel.id,
        targetId: targetLabel.id,
      });

      const recipeLabels = await prisma.recipeLabel.findMany({
        where: { recipeId: recipe.id },
      });
      expect(recipeLabels.map((recipeLabel) => recipeLabel.labelId)).toEqual([
        targetLabel.id,
      ]);
      expect(
        await prisma.label.findUnique({ where: { id: sourceLabel.id } }),
      ).toEqual(null);
    });

    test("updates syncUpdatedAt for every recipe of the source label when labels are merged", async ({
      trpc,
      user,
    }) => {
      const sourceLabel = await createLabelWithCleanTitle(user.id);
      const targetLabel = await createLabelWithCleanTitle(user.id);
      const sourceRecipe = await createLegacyRecipe(user.id, [sourceLabel.id]);
      const sharedRecipe = await createLegacyRecipe(user.id, [
        sourceLabel.id,
        targetLabel.id,
      ]);
      await createLegacyRecipe(user.id, [targetLabel.id]);

      await trpc.labels.mergeLabels({
        sourceId: sourceLabel.id,
        targetId: targetLabel.id,
      });

      expect(await getRecipeIdsWithChangedSyncUpdatedAt(trpc)).toEqual(
        [sourceRecipe.id, sharedRecipe.id].sort(),
      );
      await expectLegacyUpdatedAt(sourceRecipe.id);
      await expectLegacyUpdatedAt(sharedRecipe.id);
    });
  });
});
