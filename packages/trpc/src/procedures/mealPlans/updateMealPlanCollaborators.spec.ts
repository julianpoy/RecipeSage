import { prisma } from "@recipesage/prisma";
import { createUser, test } from "../../testutils";

describe("updateMealPlanCollaborators", () => {
  test("adds and removes people without changing the others", async ({
    trpc,
    user,
    user2,
  }) => {
    const otherUser = await createUser();
    const { id } = await prisma.mealPlan.create({
      data: {
        title: "shared",
        userId: user.id,
        collaboratorUsers: { create: { userId: otherUser.id } },
      },
    });
    const getCollaboratorIds = async () => {
      const collaborators = await prisma.mealPlanCollaborator.findMany({
        where: { mealPlanId: id },
      });
      return collaborators.map((collaborator) => collaborator.userId).sort();
    };

    await trpc.mealPlans.updateMealPlanCollaborators({
      id,
      addUserIds: [user2.id, otherUser.id],
    });
    expect(await getCollaboratorIds()).toEqual([otherUser.id, user2.id].sort());

    await trpc.mealPlans.updateMealPlanCollaborators({
      id,
      removeUserIds: [otherUser.id],
    });
    expect(await getCollaboratorIds()).toEqual([user2.id]);

    await prisma.user.delete({ where: { id: otherUser.id } });
  });

  test("rejects a collaborator who is not the owner", async ({
    trpc2,
    user,
    user2,
  }) => {
    const { id } = await prisma.mealPlan.create({
      data: {
        title: "shared",
        userId: user.id,
        collaboratorUsers: { create: { userId: user2.id } },
      },
    });

    await expect(
      trpc2.mealPlans.updateMealPlanCollaborators({
        id,
        removeUserIds: [user2.id],
      }),
    ).rejects.toThrow("Meal plan not found or you do not own it");
  });

  test("rejects a blocked user and the owner", async ({
    trpc,
    user,
    user2,
  }) => {
    const { id } = await prisma.mealPlan.create({
      data: { title: "mine", userId: user.id },
    });
    await prisma.userBlock.create({
      data: { blockerUserId: user2.id, blockedUserId: user.id },
    });

    for (const userId of [user2.id, user.id]) {
      await expect(
        trpc.mealPlans.updateMealPlanCollaborators({
          id,
          addUserIds: [userId],
        }),
      ).rejects.toThrow(
        "One or more of the collaborators you specified are not valid",
      );
    }
  });
});
