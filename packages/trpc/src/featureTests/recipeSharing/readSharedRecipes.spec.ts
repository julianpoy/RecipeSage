import { prisma } from "@recipesage/prisma";
import { labelFactory, recipeFactory } from "@recipesage/util/server/general";
import { addPersonalRecipeData, shareWithFriend, test } from "../../testutils";

describe("reading shared recipes", () => {
  test("shows each person their own labels, rating and last made date", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    const ownerLabel = await prisma.label.create({
      data: labelFactory(user.id),
    });
    const recipe = await prisma.recipe.create({
      data: {
        ...recipeFactory(user.id),
        recipePersonalDetails: { create: { userId: user.id, rating: 5 } },
        recipeLabels: { create: { labelId: ownerLabel.id } },
      },
    });
    await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user2.id,
      labelId: ownerLabel.id,
    });

    const beforeOwnData = await trpc2.recipes.getRecipe({ id: recipe.id });
    expect(beforeOwnData.accessLevel).toEqual("VIEWER");
    expect(beforeOwnData.rating).toBeNull();
    expect(beforeOwnData.recipeLabels).toEqual([]);

    const friendLabel = await addPersonalRecipeData(user2.id, recipe.id);

    const forFriend = await trpc2.recipes.getRecipe({ id: recipe.id });
    expect(forFriend.rating).toEqual(2);
    expect(forFriend.recipeLabels.map((el) => el.label.id)).toEqual([
      friendLabel.id,
    ]);
    const [synced] = await trpc2.recipes.getRecipesByIds({
      ids: [recipe.id],
    });
    expect(synced.rating).toEqual(2);
    expect(synced.accessLevel).toEqual("VIEWER");

    const forOwner = await trpc.recipes.getRecipe({ id: recipe.id });
    expect(forOwner.accessLevel).toEqual("OWNER");
    expect(forOwner.rating).toEqual(5);
    expect(forOwner.recipeLabels.map((el) => el.label.id)).toEqual([
      ownerLabel.id,
    ]);
  });

  test("does not share a recipe of a third person that has the shared label", async ({
    trpc2,
    user,
    user2,
  }) => {
    const thirdPerson = await prisma.user.create({
      data: { name: "third", email: `${crypto.randomUUID()}@example.com` },
    });
    const thirdPersonRecipe = await prisma.recipe.create({
      data: recipeFactory(thirdPerson.id),
    });
    const label = await prisma.label.create({
      data: {
        ...labelFactory(user.id),
        recipeLabels: { create: { recipeId: thirdPersonRecipe.id } },
      },
    });
    await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user2.id,
      labelId: label.id,
      accessLevel: "EDITOR",
    });

    const recipe = await trpc2.recipes.getRecipe({
      id: thirdPersonRecipe.id,
    });
    expect(recipe.accessLevel).toEqual("PUBLIC");
    await expect(
      trpc2.recipes.getRecipeVersions({ recipeId: thirdPersonRecipe.id }),
    ).rejects.toThrow("You can only see past versions");
    expect(await trpc2.recipes.getSyncRecipesManifestV1()).toEqual([]);

    await prisma.user.delete({ where: { id: thirdPerson.id } });
  });

  test("does not show a friend's inbox in the caller's inbox", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    const [, own] = await Promise.all(
      [user.id, user2.id].map((userId) =>
        prisma.recipe.create({
          data: { ...recipeFactory(userId), title: "Inbox", folder: "inbox" },
        }),
      ),
    );
    await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user2.id,
    });
    const folder = "inbox";

    for (const orderBy of ["title", "lastMadeAt"] as const) {
      const listed = await trpc2.recipes.getRecipes({
        folder,
        orderBy,
        orderDirection: "asc",
        offset: 0,
        limit: 10,
        includeAllFriends: true,
      });
      expect(listed.totalCount).toEqual(1);
      expect(listed.recipes.map((recipe) => recipe.id)).toEqual([own.id]);
    }
    const searchTerm = "inbox";
    const found = await trpc2.recipes.searchRecipes({
      searchTerm,
      folder,
      includeAllFriends: true,
    });
    expect(found.recipes.map((recipe) => recipe.id)).toEqual([own.id]);
    const foundOfOwner = await trpc2.recipes.searchRecipes({
      searchTerm,
      folder,
      userIds: [user.id],
    });
    expect(foundOfOwner.recipes).toEqual([]);
    expect(await trpc2.recipes.getRecipeCount({ folder })).toEqual({
      count: 1,
    });
    expect(await trpc.recipes.getRecipeCount({ folder })).toEqual({
      count: 1,
    });
  });

  test("filters and sorts My Recipes by the caller's own data", async ({
    trpc2,
    user,
    user2,
  }) => {
    const ownerLabel = await prisma.label.create({
      data: { ...labelFactory(user.id), title: "ownerlabel" },
    });
    const shared = await prisma.recipe.create({
      data: {
        ...recipeFactory(user.id),
        recipePersonalDetails: {
          create: {
            userId: user.id,
            rating: 5,
            lastMadeAt: new Date("2026-03-01"),
          },
        },
        recipeLabels: { create: { labelId: ownerLabel.id } },
      },
    });
    const own = await prisma.recipe.create({
      data: {
        ...recipeFactory(user2.id),
        recipePersonalDetails: {
          create: {
            userId: user2.id,
            rating: 4,
            lastMadeAt: new Date("2026-02-01"),
          },
        },
      },
    });
    await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user2.id,
    });
    const friendLabel = await addPersonalRecipeData(user2.id, shared.id);
    await prisma.recipePersonalDetails.updateMany({
      where: { userId: user2.id, recipeId: shared.id },
      data: { lastMadeAt: new Date("2026-01-01") },
    });

    const list = async (
      args: Partial<Parameters<typeof trpc2.recipes.getRecipes>[0]>,
    ) => {
      const { recipes, totalCount } = await trpc2.recipes.getRecipes({
        folder: "main",
        orderBy: "lastMadeAt",
        orderDirection: "desc",
        offset: 0,
        limit: 10,
        includeAllFriends: true,
        ...args,
      });
      expect(totalCount).toEqual(recipes.length);
      return recipes.map((recipe) => recipe.id);
    };

    expect(await list({})).toEqual([own.id, shared.id]);
    expect(await list({ orderDirection: "asc" })).toEqual([shared.id, own.id]);
    for (const orderBy of ["lastMadeAt", "title"] as const) {
      expect(await list({ orderBy, ratings: [2] })).toEqual([shared.id]);
      expect(await list({ orderBy, ratings: [5] })).toEqual([]);
      expect(await list({ orderBy, ratings: [null] })).toEqual([]);
      expect(await list({ orderBy, labels: [friendLabel.title] })).toEqual([
        shared.id,
      ]);
      expect(await list({ orderBy, labels: ["ownerlabel"] })).toEqual([]);
      expect(await list({ orderBy, labels: ["unlabeled"] })).toEqual([own.id]);
    }
    expect(await list({ includeAllFriends: false })).toEqual([own.id]);
    expect(
      await list({
        includeAllFriends: false,
        userIds: [user.id],
        labels: ["ownerlabel"],
        ratings: [2],
      }),
    ).toEqual([shared.id]);
  });
});
