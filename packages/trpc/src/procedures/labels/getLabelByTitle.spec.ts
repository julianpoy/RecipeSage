import { prisma } from "@recipesage/prisma";
import { labelFactory, recipeFactory } from "@recipesage/util/server/general";
import { shareWithFriend, test } from "../../testutils";

describe("getLabelByTitle", () => {
  test("returns the caller's label with that title", async ({
    trpc,
    user,
    user2,
  }) => {
    const [label] = await Promise.all(
      [user.id, user2.id].map((userId) =>
        prisma.label.create({
          data: { ...labelFactory(userId), title: "dinner" },
        }),
      ),
    );

    const response = await trpc.labels.getLabelByTitle({ title: "dinner" });

    expect(response.id).toEqual(label.id);
  });

  test("counts own recipes and recipes that are shared with the caller", async ({
    trpc,
    user,
    user2,
  }) => {
    const label = await prisma.label.create({
      data: { ...labelFactory(user.id), title: "dinner" },
    });
    const createLabeledRecipe = (userId: string) =>
      prisma.recipe.create({
        data: {
          ...recipeFactory(userId),
          recipeLabels: { create: { labelId: label.id } },
        },
      });
    await createLabeledRecipe(user.id);
    await createLabeledRecipe(user2.id);
    const sharedRecipe = await createLabeledRecipe(user2.id);
    await shareWithFriend({
      ownerUserId: user2.id,
      recipientUserId: user.id,
      recipeId: sharedRecipe.id,
    });

    const response = await trpc.labels.getLabelByTitle({ title: "dinner" });

    expect(response._count.recipeLabels).toEqual(2);
  });

  test("throws when the caller has no label with that title", async ({
    trpc,
  }) => {
    await expect(
      trpc.labels.getLabelByTitle({ title: "dinner" }),
    ).rejects.toThrow("A label with that title was not found");
  });
});
