import { prisma, PrintTokenResourceType } from "@recipesage/prisma";
import {
  recipeFactory,
  validatePrintToken,
} from "@recipesage/util/server/general";
import { test, anonymousTrpc } from "../../testutils";

describe("createPrintToken", () => {
  describe("success", () => {
    test("creates a token that works only for the requested recipe", async ({
      trpc,
      user,
    }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });

      const response = await trpc.users.createPrintToken({
        resourceType: PrintTokenResourceType.RECIPE,
        resourceId: recipe.id,
      });

      expect(response.expiresAt.getTime()).toBeGreaterThan(Date.now());
      expect(response.expiresAt.getTime()).toBeLessThanOrEqual(
        Date.now() + 2 * 60 * 60 * 1000,
      );
      expect(
        await validatePrintToken(response.token, {
          resourceType: PrintTokenResourceType.RECIPE,
          resourceId: recipe.id,
        }),
      ).toEqual({ userId: user.id });
    });

    test("creates a token for a meal plan the caller collaborates on", async ({
      trpc2,
      user,
      user2,
    }) => {
      const mealPlan = await prisma.mealPlan.create({
        data: {
          title: "Dinners",
          userId: user.id,
          collaboratorUsers: {
            createMany: {
              data: [{ userId: user2.id }],
            },
          },
        },
      });

      const response = await trpc2.users.createPrintToken({
        resourceType: PrintTokenResourceType.MEAL_PLAN,
        resourceId: mealPlan.id,
      });

      expect(
        await validatePrintToken(response.token, {
          resourceType: PrintTokenResourceType.MEAL_PLAN,
          resourceId: mealPlan.id,
        }),
      ).toEqual({ userId: user2.id });
    });

    test("creates a token for the caller's shopping list", async ({
      trpc,
      user,
    }) => {
      const shoppingList = await prisma.shoppingList.create({
        data: {
          title: "Groceries",
          userId: user.id,
        },
      });

      const response = await trpc.users.createPrintToken({
        resourceType: PrintTokenResourceType.SHOPPING_LIST,
        resourceId: shoppingList.id,
      });

      expect(
        await validatePrintToken(response.token, {
          resourceType: PrintTokenResourceType.SHOPPING_LIST,
          resourceId: shoppingList.id,
        }),
      ).toEqual({ userId: user.id });
    });

    test("creates a token for another user's recipe that only works for the caller", async ({
      trpc2,
      user,
      user2,
    }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });

      const response = await trpc2.users.createPrintToken({
        resourceType: PrintTokenResourceType.RECIPE,
        resourceId: recipe.id,
      });

      expect(
        await validatePrintToken(response.token, {
          resourceType: PrintTokenResourceType.RECIPE,
          resourceId: recipe.id,
        }),
      ).toEqual({ userId: user2.id });
    });

    test("creates a token for a shopping list the caller collaborates on", async ({
      trpc2,
      user,
      user2,
    }) => {
      const shoppingList = await prisma.shoppingList.create({
        data: {
          title: "Groceries",
          userId: user.id,
          collaboratorUsers: {
            createMany: {
              data: [{ userId: user2.id }],
            },
          },
        },
      });

      const response = await trpc2.users.createPrintToken({
        resourceType: PrintTokenResourceType.SHOPPING_LIST,
        resourceId: shoppingList.id,
      });

      expect(
        await validatePrintToken(response.token, {
          resourceType: PrintTokenResourceType.SHOPPING_LIST,
          resourceId: shoppingList.id,
        }),
      ).toEqual({ userId: user2.id });
    });
  });

  describe("error", () => {
    test("throws for a meal plan the caller has no access to", async ({
      trpc2,
      user,
    }) => {
      const mealPlan = await prisma.mealPlan.create({
        data: {
          title: "Dinners",
          userId: user.id,
        },
      });

      await expect(
        trpc2.users.createPrintToken({
          resourceType: PrintTokenResourceType.MEAL_PLAN,
          resourceId: mealPlan.id,
        }),
      ).rejects.toThrow("Could not find that item or you do not have access");
    });

    test("throws for a shopping list the caller has no access to", async ({
      trpc2,
      user,
    }) => {
      const shoppingList = await prisma.shoppingList.create({
        data: {
          title: "Groceries",
          userId: user.id,
        },
      });

      await expect(
        trpc2.users.createPrintToken({
          resourceType: PrintTokenResourceType.SHOPPING_LIST,
          resourceId: shoppingList.id,
        }),
      ).rejects.toThrow("Could not find that item or you do not have access");
    });

    test("throws for a recipe that does not exist", async ({ trpc }) => {
      await expect(
        trpc.users.createPrintToken({
          resourceType: PrintTokenResourceType.RECIPE,
          resourceId: "00000000-0c70-4718-aacc-05add19096b5",
        }),
      ).rejects.toThrow("Could not find that item or you do not have access");
    });

    test("throws when the caller is not logged in", async () => {
      await expect(
        anonymousTrpc.users.createPrintToken({
          resourceType: PrintTokenResourceType.RECIPE,
          resourceId: "00000000-0c70-4718-aacc-05add19096b5",
        }),
      ).rejects.toThrow("Must be logged in");
    });
  });
});
