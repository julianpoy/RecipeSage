import { prisma, RecipeShareType } from "@recipesage/prisma";
import { labelFactory, recipeFactory } from "@recipesage/util/server/general";
import {
  addPersonalRecipeData,
  countPersonalRecipeData,
  createFriendship,
  shareWithFriend,
  test,
} from "../../testutils";

describe("saveRecipeShares", () => {
  describe("success", () => {
    test("shares all recipes, and changes the access level of an existing share", async ({
      trpc,
      user,
      user2,
    }) => {
      await createFriendship(user.id, user2.id);
      const target = { type: RecipeShareType.ALL_RECIPES };

      await trpc.recipeShares.saveRecipeShares({
        target,
        recipients: [{ userId: user2.id, accessLevel: "viewer" }],
      });
      await trpc.recipeShares.saveRecipeShares({
        target,
        recipients: [{ userId: user2.id, accessLevel: "editor" }],
      });

      const recipeShares = await prisma.recipeShare.findMany({
        where: { ownerUserId: user.id },
      });
      expect(recipeShares).toHaveLength(1);
      expect(recipeShares[0].recipientUserId).toEqual(user2.id);
      expect(recipeShares[0].canEdit).toEqual(true);
    });

    test("keeps the shares of other recipes when one is removed", async ({
      trpc,
      user,
      user2,
    }) => {
      await createFriendship(user.id, user2.id);
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });
      const label = await prisma.label.create({ data: labelFactory(user.id) });
      const recipeTarget = {
        type: RecipeShareType.RECIPE,
        recipeId: recipe.id,
      };
      await trpc.recipeShares.saveRecipeShares({
        target: recipeTarget,
        recipients: [{ userId: user2.id, accessLevel: "viewer" }],
      });
      await trpc.recipeShares.saveRecipeShares({
        target: { type: RecipeShareType.LABEL, labelId: label.id },
        recipients: [{ userId: user2.id, accessLevel: "viewer" }],
      });

      await trpc.recipeShares.saveRecipeShares({
        target: recipeTarget,
        recipients: [{ userId: user2.id, accessLevel: "none" }],
      });

      const recipeShares = await prisma.recipeShare.findMany({
        where: { ownerUserId: user.id },
      });
      expect(recipeShares.map((recipeShare) => recipeShare.labelId)).toEqual([
        label.id,
      ]);
    });

    test("removes the friend's personal data and keeps their meal plan item as text", async ({
      trpc,
      user,
      user2,
    }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });
      await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
        recipeId: recipe.id,
      });
      await addPersonalRecipeData(user2.id, recipe.id);
      const mealPlan = await prisma.mealPlan.create({
        data: {
          title: "plan",
          userId: user2.id,
          items: {
            create: {
              userId: user2.id,
              title: "Tuesday dinner",
              recipeId: recipe.id,
              scheduledDate: new Date("2026-01-01"),
              meal: "dinner",
            },
          },
        },
      });

      await trpc.recipeShares.saveRecipeShares({
        target: { type: RecipeShareType.RECIPE, recipeId: recipe.id },
        recipients: [{ userId: user2.id, accessLevel: "none" }],
      });

      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(0);
      const mealPlanItem = await prisma.mealPlanItem.findFirstOrThrow({
        where: { mealPlanId: mealPlan.id },
      });
      expect(mealPlanItem.recipeId).toBeNull();
      expect(mealPlanItem.title).toEqual("Tuesday dinner");
    });

    test("keeps the friend's personal data while another share still includes the recipe", async ({
      trpc,
      user,
      user2,
    }) => {
      const label = await prisma.label.create({ data: labelFactory(user.id) });
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          recipeLabels: { create: { labelId: label.id } },
        },
      });
      await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
        labelId: label.id,
      });
      await trpc.recipeShares.saveRecipeShares({
        target: { type: RecipeShareType.ALL_RECIPES },
        recipients: [{ userId: user2.id, accessLevel: "viewer" }],
      });
      await addPersonalRecipeData(user2.id, recipe.id);

      await trpc.recipeShares.saveRecipeShares({
        target: { type: RecipeShareType.ALL_RECIPES },
        recipients: [{ userId: user2.id, accessLevel: "none" }],
      });

      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(2);
    });
  });

  describe("error", () => {
    test("rejects a user who is not a friend", async ({ trpc, user2 }) => {
      await expect(
        trpc.recipeShares.saveRecipeShares({
          target: { type: RecipeShareType.ALL_RECIPES },
          recipients: [{ userId: user2.id, accessLevel: "viewer" }],
        }),
      ).rejects.toThrow("You can only share recipes with your friends");
    });

    test("rejects a recipe that a friend owns", async ({
      trpc,
      user,
      user2,
    }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user2.id),
      });
      await shareWithFriend({
        ownerUserId: user2.id,
        recipientUserId: user.id,
        recipeId: recipe.id,
        canEdit: true,
      });

      await expect(
        trpc.recipeShares.saveRecipeShares({
          target: { type: RecipeShareType.RECIPE, recipeId: recipe.id },
          recipients: [{ userId: user2.id, accessLevel: "viewer" }],
        }),
      ).rejects.toThrow("Recipe not found");
    });

    test("rejects a label that another user owns", async ({
      trpc,
      user,
      user2,
    }) => {
      await createFriendship(user.id, user2.id);
      const label = await prisma.label.create({ data: labelFactory(user2.id) });

      await expect(
        trpc.recipeShares.saveRecipeShares({
          target: { type: RecipeShareType.LABEL, labelId: label.id },
          recipients: [{ userId: user2.id, accessLevel: "viewer" }],
        }),
      ).rejects.toThrow("Label not found");
    });
  });
});
