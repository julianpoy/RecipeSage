import { prisma } from "@recipesage/prisma";
import { createFriendship, test } from "../../testutils";

describe("createMealPlan", () => {
  describe("success", () => {
    test("creates a meal plan with collaborators", async ({
      trpc,
      user,
      user2,
    }) => {
      await createFriendship(user.id, user2.id);
      const response = await trpc.mealPlans.createMealPlan({
        title: "Protein",
        collaboratorUserIds: [user2.id],
      });

      const mealPlan = await prisma.mealPlan.findUnique({
        where: { id: response.id },
        include: { collaboratorUsers: true },
      });
      expect(mealPlan?.title).toEqual("Protein");
      expect(mealPlan?.userId).toEqual(user.id);
      expect(mealPlan?.collaboratorUsers.map((c) => c.userId)).toEqual([
        user2.id,
      ]);
    });
  });

  describe("error", () => {
    test("throws when a collaborator user id is invalid", async ({ trpc }) => {
      await expect(
        trpc.mealPlans.createMealPlan({
          title: "Protein",
          collaboratorUserIds: ["00000ca5-50e7-4144-bc11-e82925837a14"],
        }),
      ).rejects.toThrow(
        "One or more of the collaborators you specified are not valid",
      );
    });

    test("throws when the caller has blocked a collaborator", async ({
      trpc,
      user,
      user2,
    }) => {
      await prisma.userBlock.create({
        data: { blockerUserId: user.id, blockedUserId: user2.id },
      });

      await expect(
        trpc.mealPlans.createMealPlan({
          title: "Protein",
          collaboratorUserIds: [user2.id],
        }),
      ).rejects.toThrow(
        "One or more of the collaborators you specified are not valid",
      );
    });

    test("throws when a collaborator has blocked the caller", async ({
      trpc,
      user,
      user2,
    }) => {
      await prisma.userBlock.create({
        data: { blockerUserId: user2.id, blockedUserId: user.id },
      });

      await expect(
        trpc.mealPlans.createMealPlan({
          title: "Protein",
          collaboratorUserIds: [user2.id],
        }),
      ).rejects.toThrow(
        "One or more of the collaborators you specified are not valid",
      );
    });
  });
});
