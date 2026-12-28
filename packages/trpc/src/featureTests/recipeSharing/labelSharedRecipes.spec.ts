import { prisma } from "@recipesage/prisma";
import { labelFactory, recipeFactory } from "@recipesage/util/server/general";
import {
  addPersonalRecipeData,
  createFriendship,
  createLegacyRecipe,
  shareWithFriend,
  test,
} from "../../testutils";

describe("labeling shared recipes", () => {
  test("lets a friend label a shared recipe but not an unshared one", async ({
    trpc2,
    user,
    user2,
  }) => {
    const [shared, unshared] = await Promise.all([
      prisma.recipe.create({ data: recipeFactory(user.id) }),
      prisma.recipe.create({ data: recipeFactory(user.id) }),
    ]);
    await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user2.id,
      recipeId: shared.id,
    });

    await trpc2.labels.upsertLabel({
      title: "mine",
      addToRecipeIds: [shared.id],
    });
    await expect(
      trpc2.labels.upsertLabel({
        title: "mine",
        addToRecipeIds: [shared.id, unshared.id],
      }),
    ).rejects.toThrow("You can only label your own recipes");
  });

  test("shows a friend's recipes with the caller's rating and labels, and filters them by the friend's labels", async ({
    trpc2,
    user,
    user2,
  }) => {
    const ownerLabel = await prisma.label.create({
      data: labelFactory(user.id),
    });
    const [recipe] = await Promise.all(
      ["first", "second"].map((title) =>
        prisma.recipe.create({
          data: {
            ...recipeFactory(user.id),
            title,
            recipePersonalDetails: { create: { userId: user.id, rating: 5 } },
            recipeLabels: { create: { labelId: ownerLabel.id } },
          },
        }),
      ),
    );
    await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user2.id,
    });
    const friendLabel = await addPersonalRecipeData(user2.id, recipe.id);

    const list: Parameters<typeof trpc2.recipes.getRecipes>[0] = {
      folder: "main",
      userIds: [user.id],
      orderBy: "title",
      orderDirection: "asc",
      offset: 0,
      limit: 10,
    };
    const all = await trpc2.recipes.getRecipes(list);
    expect(all.recipes.map((el) => el.rating)).toEqual([2, null]);
    expect(
      all.recipes.map((el) => el.recipeLabels.map(({ label }) => label.title)),
    ).toEqual([[friendLabel.title], []]);

    const rated = await trpc2.recipes.getRecipes({ ...list, ratings: [2] });
    expect(rated.recipes.map((el) => el.id)).toEqual([recipe.id]);
    const ratedByOwner = await trpc2.recipes.getRecipes({
      ...list,
      ratings: [5],
    });
    expect(ratedByOwner.totalCount).toEqual(0);
    const labeled = await trpc2.recipes.getRecipes({
      ...list,
      labels: [ownerLabel.title],
    });
    expect(labeled.totalCount).toEqual(2);
  });

  test("does not match a friend's label with the same title", async ({
    trpc2,
    user,
    user2,
  }) => {
    const [, own] = await Promise.all(
      [user.id, user2.id].map(async (userId) => {
        const label = await prisma.label.create({
          data: { ...labelFactory(userId), title: "dinner" },
        });
        return prisma.recipe.create({
          data: {
            ...recipeFactory(userId),
            title: "Dinner soup",
            recipeLabels: { create: { labelId: label.id } },
          },
        });
      }),
    );
    await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user2.id,
    });

    const searchInput: Parameters<typeof trpc2.recipes.searchRecipes>[0] = {
      folder: "main",
      labels: ["dinner"],
      includeAllFriends: true,
      searchTerm: "soup",
    };
    const listInput: Parameters<typeof trpc2.recipes.getRecipes>[0] = {
      folder: "main",
      labels: ["dinner"],
      includeAllFriends: true,
      orderBy: "title",
      orderDirection: "asc",
      offset: 0,
      limit: 10,
    };

    const listed = await trpc2.recipes.getRecipes(listInput);
    expect(listed.recipes.map((recipe) => recipe.id)).toEqual([own.id]);
    const found = await trpc2.recipes.searchRecipes(searchInput);
    expect(found.recipes.map((recipe) => recipe.id)).toEqual([own.id]);
  });

  test("leaves recipes that are not shared anymore out of label counts until they are shared again", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    const recipe = await createLegacyRecipe(user.id);
    await createFriendship(user.id, user2.id);
    const share = () =>
      trpc.recipeShares.upsertRecipeShares({
        shares: [
          {
            recipientUserId: user2.id,
            target: { type: "RECIPE", recipeId: recipe.id },
            accessLevel: "VIEWER",
          },
        ],
      });
    const getLabelCounts = async () =>
      (await trpc2.labels.getLabels()).map(
        (label) => label._count.recipeLabels,
      );

    await share();
    const label = await addPersonalRecipeData(user2.id, recipe.id);
    expect(await getLabelCounts()).toEqual([1]);

    const [recipeShare] = await prisma.recipeShare.findMany({
      where: { ownerUserId: user.id },
    });
    await trpc.recipeShares.deleteRecipeShares({ ids: [recipeShare.id] });
    expect(await getLabelCounts()).toEqual([0]);
    expect(await trpc.recipes.getRecipe({ id: recipe.id })).toMatchObject({
      rating: null,
      recipeLabels: [],
    });

    await share();
    expect(await getLabelCounts()).toEqual([1]);
    expect(
      (await trpc2.recipes.getRecipe({ id: recipe.id })).recipeLabels.map(
        (recipeLabel) => recipeLabel.label.id,
      ),
    ).toEqual([label.id]);
  });
});
