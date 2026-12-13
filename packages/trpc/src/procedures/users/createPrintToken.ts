import { prisma, PrintTokenResourceType } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  getAccessToMealPlan,
  getAccessToShoppingList,
  MealPlanAccessLevel,
  ShoppingListAccessLevel,
} from "@recipesage/util/server/db";
import {
  generatePrintToken,
  type PrintableResource,
} from "@recipesage/util/server/general";

const canPrintResource = async (
  userId: string,
  printableResource: PrintableResource,
) => {
  switch (printableResource.resourceType) {
    case PrintTokenResourceType.RECIPE: {
      const recipe = await prisma.recipe.findUnique({
        where: {
          id: printableResource.resourceId,
        },
        select: {
          id: true,
        },
      });
      return !!recipe;
    }
    case PrintTokenResourceType.MEAL_PLAN: {
      const access = await getAccessToMealPlan(
        userId,
        printableResource.resourceId,
      );
      return access.level !== MealPlanAccessLevel.None;
    }
    case PrintTokenResourceType.SHOPPING_LIST: {
      const access = await getAccessToShoppingList(
        userId,
        printableResource.resourceId,
      );
      return access.level !== ShoppingListAccessLevel.None;
    }
  }
};

export const createPrintToken = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/users/createPrintToken",
      tags: ["users"],
      summary:
        "Create a short-lived token that can only load the print view of one recipe, meal plan, or shopping list",
      protect: true,
    },
  })
  .input(
    z.object({
      resourceType: z.enum(PrintTokenResourceType),
      resourceId: z.uuid(),
    }),
  )
  .output(
    z.object({
      token: z.string(),
      expiresAt: z.date(),
    }),
  )
  .mutation(async ({ ctx, input }) => {
    const canPrint = await canPrintResource(ctx.session.userId, input);

    if (!canPrint) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Could not find that item or you do not have access",
      });
    }

    return generatePrintToken(ctx.session.userId, input);
  });
