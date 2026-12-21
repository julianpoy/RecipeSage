import { prisma } from "@recipesage/prisma";
import {
  test,
  createLegacyRecipe,
  createLabelWithCleanTitle,
  createLabelGroupForUser,
  getRecipeIdsWithChangedSyncUpdatedAt,
  expectLegacyUpdatedAt,
} from "../../testutils";

describe("updateLabelGroup", () => {
  describe("success", () => {
    test("updates the label group's title and attached labels", async ({
      trpc,
      user,
    }) => {
      const label = await prisma.label.create({
        data: {
          userId: user.id,
          title: "meat",
        },
      });
      const labelGroup = await prisma.labelGroup.create({
        data: {
          userId: user.id,
          title: "meat",
          warnWhenNotPresent: true,
        },
      });

      const response = await trpc.labelGroups.updateLabelGroup({
        id: labelGroup.id,
        title: "fish",
        labelIds: [label.id],
        warnWhenNotPresent: true,
      });
      expect(response.title).toEqual("fish");

      const updatedLabelGroup = await prisma.labelGroup.findUnique({
        where: { id: labelGroup.id },
      });
      expect(updatedLabelGroup?.title).toEqual("fish");

      const updatedLabel = await prisma.label.findUnique({
        where: { id: label.id },
      });
      expect(updatedLabel?.labelGroupId).toEqual(labelGroup.id);
    });

    test("updates syncUpdatedAt for recipes of labels added to and removed from a label group", async ({
      trpc,
      user,
    }) => {
      const labelGroup = await createLabelGroupForUser(user.id);
      const removedLabel = await createLabelWithCleanTitle(
        user.id,
        labelGroup.id,
      );
      const addedLabel = await createLabelWithCleanTitle(user.id);
      const removedRecipe = await createLegacyRecipe(user.id, [
        removedLabel.id,
      ]);
      const addedRecipe = await createLegacyRecipe(user.id, [addedLabel.id]);
      await createLegacyRecipe(user.id);

      await trpc.labelGroups.updateLabelGroup({
        id: labelGroup.id,
        title: "meals",
        labelIds: [addedLabel.id],
        warnWhenNotPresent: false,
      });

      expect(await getRecipeIdsWithChangedSyncUpdatedAt(trpc)).toEqual(
        [removedRecipe.id, addedRecipe.id].sort(),
      );
      await expectLegacyUpdatedAt(removedRecipe.id);
      await expectLegacyUpdatedAt(addedRecipe.id);
    });
  });

  describe("error", () => {
    test("throws when another label group already has the new title", async ({
      trpc,
      user,
    }) => {
      const labelGroup = await prisma.labelGroup.create({
        data: {
          userId: user.id,
          title: "pasta",
          warnWhenNotPresent: true,
        },
      });
      await prisma.labelGroup.create({
        data: {
          userId: user.id,
          title: "veggie",
          warnWhenNotPresent: true,
        },
      });

      await expect(
        trpc.labelGroups.updateLabelGroup({
          id: labelGroup.id,
          title: "veggie",
          labelIds: [],
          warnWhenNotPresent: true,
        }),
      ).rejects.toThrow("Conflicting labelGroup title");
    });
  });
});
