import { prisma } from "@recipesage/prisma";
import { recipeFactory } from "@recipesage/util/server/general";
import { createFriendship, test } from "../../testutils";

describe("sharing meal plans", () => {
  test("lets a friend plan their own recipes until the owner stops sharing the plan", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    await createFriendship(user.id, user2.id);
    const { id } = await trpc.mealPlans.createMealPlan({
      title: "This week",
      collaboratorUserIds: [user2.id],
    });
    const recipe = await prisma.recipe.create({
      data: recipeFactory(user2.id),
    });
    const addItem = () =>
      trpc2.mealPlans.createMealPlanItems({
        mealPlanId: id,
        items: [
          {
            title: "Dinner at home",
            recipeId: recipe.id,
            scheduledDate: "2026-12-24",
            meal: "dinner",
            notes: "",
          },
        ],
      });

    const received = await trpc2.mealPlans.getMealPlans();
    expect(received.map((mealPlan) => mealPlan.id)).toEqual([id]);

    await addItem();
    const [item] = await trpc.mealPlans.getMealPlanItems({ mealPlanId: id });
    expect(item).toMatchObject({
      title: "Dinner at home",
      recipe: { id: recipe.id },
    });

    await trpc.mealPlans.updateMealPlan({ id, collaboratorUserIds: [] });
    expect(await trpc2.mealPlans.getMealPlans()).toEqual([]);
    await expect(addItem()).rejects.toThrow("do not have access");
  });

  test("keeps the plan shared when friends part, and ends it when one blocks the other", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    await createFriendship(user.id, user2.id);
    await trpc.mealPlans.createMealPlan({
      title: "This week",
      collaboratorUserIds: [user2.id],
    });

    await trpc.users.deleteFriendship({ friendId: user2.id });
    expect(await trpc2.mealPlans.getMealPlans()).toHaveLength(1);

    await trpc.users.blockUser({ userId: user2.id });
    expect(await trpc2.mealPlans.getMealPlans()).toEqual([]);
  });
});
