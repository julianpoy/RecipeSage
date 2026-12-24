import { prisma } from "@recipesage/prisma";
import { lockRecipes } from "@recipesage/util/server/db";
import {
  labelFactory,
  recipeFactory,
  recipeShareFactory,
} from "@recipesage/util/server/general";
import {
  addPersonalRecipeData,
  createFriendship,
  countPersonalRecipeData,
  createActiveSubscription,
  createLabelledRecipe,
  createLegacyRecipe,
  createMealPlanItem,
  getMealPlanItemRecipeId,
  legacyRecipeDate,
  shareWithFriend,
  test,
} from "../../testutils";

describe("shared recipes", () => {
  describe("reading", () => {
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
      expect(beforeOwnData.accessLevel).toEqual("viewer");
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
      expect(synced.accessLevel).toEqual("viewer");

      const forOwner = await trpc.recipes.getRecipe({ id: recipe.id });
      expect(forOwner.accessLevel).toEqual("owner");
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
        canEdit: true,
      });

      const recipe = await trpc2.recipes.getRecipe({
        id: thirdPersonRecipe.id,
      });
      expect(recipe.accessLevel).toEqual("none");
      await expect(
        trpc2.recipes.getRecipeVersions({ recipeId: thirdPersonRecipe.id }),
      ).rejects.toThrow("Recipe not found");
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

      const list: Parameters<typeof trpc2.recipes.getRecipesV2>[0] = {
        folder: "main",
        userIds: [user.id],
        orderBy: "title",
        orderDirection: "asc",
        offset: 0,
        limit: 10,
      };
      const all = await trpc2.recipes.getRecipesV2(list);
      expect(all.recipes.map((el) => el.rating)).toEqual([2, null]);
      expect(
        all.recipes.map((el) =>
          el.recipeLabels.map(({ label }) => label.title),
        ),
      ).toEqual([[friendLabel.title], []]);

      const rated = await trpc2.recipes.getRecipesV2({ ...list, ratings: [2] });
      expect(rated.recipes.map((el) => el.id)).toEqual([recipe.id]);
      const ratedByOwner = await trpc2.recipes.getRecipesV2({
        ...list,
        ratings: [5],
      });
      expect(ratedByOwner.totalCount).toEqual(0);
      const labeled = await trpc2.recipes.getRecipesV2({
        ...list,
        labels: [ownerLabel.title],
      });
      expect(labeled.totalCount).toEqual(2);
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
        args: Partial<Parameters<typeof trpc2.recipes.getRecipesV2>[0]>,
      ) => {
        const { recipes, totalCount } = await trpc2.recipes.getRecipesV2({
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
      expect(await list({ orderDirection: "asc" })).toEqual([
        shared.id,
        own.id,
      ]);
      for (const orderBy of ["lastMadeAt", "title"] as const) {
        expect(await list({ orderBy, ratings: [2] })).toEqual([shared.id]);
        expect(await list({ orderBy, ratings: [5] })).toEqual([]);
        expect(await list({ orderBy, ratings: [null] })).toEqual([]);
        expect(await list({ orderBy, labels: [friendLabel.title] })).toEqual([
          shared.id,
        ]);
        expect(await list({ orderBy, labels: ["ownerlabel"] })).toEqual([]);
        expect(await list({ orderBy, labels: ["unlabeled"] })).toEqual([
          own.id,
        ]);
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

    test("filters by labels of friends and the caller together only in the first version", async ({
      trpc2,
      user,
      user2,
    }) => {
      const [shared, own] = await Promise.all(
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
      const getSortedIds = ({ recipes }: { recipes: { id: string }[] }) =>
        recipes.map((recipe) => recipe.id).sort();
      const { recipes } = trpc2;

      const ownAndShared = [shared.id, own.id].sort();
      expect(getSortedIds(await recipes.getRecipes(listInput))).toEqual(
        ownAndShared,
      );
      expect(getSortedIds(await recipes.searchRecipes(searchInput))).toEqual(
        ownAndShared,
      );
      expect(getSortedIds(await recipes.getRecipesV2(listInput))).toEqual([
        own.id,
      ]);
      expect(getSortedIds(await recipes.searchRecipesV2(searchInput))).toEqual([
        own.id,
      ]);
    });
  });

  describe("editing", () => {
    test("lets an editor change the content without changing the owner's data", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const ownerLabel = await prisma.label.create({
        data: labelFactory(user.id),
      });
      const recipe = await createLegacyRecipe(user.id, [ownerLabel.id]);
      await trpc.recipes.updateRecipe({ id: recipe.id, rating: 5 });
      await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
        canEdit: true,
      });
      const editorLabel = await prisma.label.create({
        data: labelFactory(user2.id),
      });

      await trpc2.recipes.updateRecipe({
        id: recipe.id,
        title: "Changed by a friend",
        rating: 1,
        lastMadeAt: "2026-05-05",
        labelIds: [editorLabel.id],
      });

      const updated = await prisma.recipe.findUniqueOrThrow({
        where: { id: recipe.id },
        include: { recipeLabels: true },
      });
      expect(updated.userId).toEqual(user.id);
      expect(updated.title).toEqual("Changed by a friend");
      expect(updated.updatedAt).not.toEqual(legacyRecipeDate);
      expect(updated.recipeLabels.map((el) => el.labelId).sort()).toEqual(
        [ownerLabel.id, editorLabel.id].sort(),
      );

      expect(await trpc.recipes.getRecipe({ id: recipe.id })).toMatchObject({
        rating: 5,
        lastMadeAt: null,
      });
      const forEditor = await trpc2.recipes.getRecipe({ id: recipe.id });
      expect(forEditor.rating).toEqual(1);
      expect(forEditor.lastMadeAt).toEqual("2026-05-05");
    });

    test("does not change updatedAt when only personal data changes", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
      });
      const ownerLabel = await prisma.label.create({
        data: labelFactory(user.id),
      });

      await trpc2.recipes.updateRecipe({ id: recipe.id, rating: 3 });
      await trpc.recipes.updateRecipe({
        id: recipe.id,
        title: recipe.title,
        ingredients: recipe.ingredients,
        labelIds: [ownerLabel.id],
        rating: 1,
      });

      const updated = await prisma.recipe.findUniqueOrThrow({
        where: { id: recipe.id },
      });
      expect(updated.updatedAt).toEqual(legacyRecipeDate);
      expect(updated.syncUpdatedAt).not.toEqual(legacyRecipeDate);
      for (const [caller, rating] of [
        [trpc, 1],
        [trpc2, 3],
      ] as const) {
        expect(await caller.recipes.getRecipe({ id: recipe.id })).toMatchObject(
          { rating },
        );
      }
    });

    test("does not treat decoded HTML entities as a change", async ({
      trpc,
      user,
    }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          ingredients: "Salt & <b>pepper</b>",
          updatedAt: legacyRecipeDate,
        },
      });

      await trpc.recipes.updateRecipe({
        id: recipe.id,
        ingredients: "Salt & pepper",
      });

      const updated = await prisma.recipe.findUniqueOrThrow({
        where: { id: recipe.id },
      });
      expect(updated.updatedAt).toEqual(legacyRecipeDate);
    });

    test("rejects a save when someone else changed the recipe", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
        canEdit: true,
      });
      const expectedUpdatedAt = legacyRecipeDate.toISOString();

      await trpc.recipes.updateRecipeV2({
        id: recipe.id,
        rating: 4,
        expectedUpdatedAt,
      });
      await trpc2.recipes.updateRecipeV2({
        id: recipe.id,
        title: "First",
        expectedUpdatedAt,
      });

      await expect(
        trpc.recipes.updateRecipeV2({
          id: recipe.id,
          title: "Second",
          expectedUpdatedAt,
        }),
      ).rejects.toThrow("Someone else changed this recipe");
      const updated = await prisma.recipe.findUniqueOrThrow({
        where: { id: recipe.id },
      });
      expect(updated.title).toEqual("First");
    });

    test("does not let a viewer change the content or an editor move or delete the recipe", async ({
      trpc2,
      user,
      user2,
    }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });
      const recipeShare = await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
      });

      await expect(
        trpc2.recipes.updateRecipe({ id: recipe.id, title: "No" }),
      ).rejects.toThrow("you can't change it");
      await expect(
        trpc2.recipes.getRecipeVersions({ recipeId: recipe.id }),
      ).rejects.toThrow("Recipe not found");

      await prisma.recipeShare.update({
        where: { id: recipeShare.id },
        data: { canEdit: true },
      });

      await expect(
        trpc2.recipes.updateRecipe({ id: recipe.id, folder: "inbox" }),
      ).rejects.toThrow("Only the owner of a recipe can move it");
      await expect(
        trpc2.recipes.deleteRecipe({ id: recipe.id }),
      ).rejects.toThrow("Recipe not found");
    });

    test("lets an editor see and restore a version that names who made the change", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      await createActiveSubscription(user.id);
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });
      await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
        recipeId: recipe.id,
        canEdit: true,
      });
      await trpc2.recipes.updateRecipe({ id: recipe.id, title: "Oops" });

      const [version] = await trpc.recipes.getRecipeVersions({
        recipeId: recipe.id,
      });
      expect(version.changedByUser?.id).toEqual(user2.id);

      await trpc2.recipes.restoreRecipeVersion({ id: version.id });

      const restored = await prisma.recipe.findUniqueOrThrow({
        where: { id: recipe.id },
      });
      expect(restored.title).toEqual(recipe.title);
      expect(restored.userId).toEqual(user.id);
    });
  });

  describe("losing access", () => {
    test("leaves recipes that are not shared anymore out of label counts until they are shared again", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      await createFriendship(user.id, user2.id);
      const share = () =>
        trpc.recipeShares.saveRecipeShares({
          recipientUserIds: [user2.id],
          targets: [{ type: "RECIPE", recipeId: recipe.id }],
          canEdit: false,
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

    const shareLabelledRecipe = async (
      ownerUserId: string,
      recipientUserId: string,
    ) => {
      const { label, recipe } = await createLabelledRecipe(ownerUserId);
      await shareWithFriend({
        ownerUserId,
        recipientUserId,
        labelId: label.id,
      });
      await addPersonalRecipeData(recipientUserId, recipe.id);
      return { label, recipe };
    };

    test("hides but keeps personal data when the owner takes the shared label off", async ({
      trpc,
      user,
      user2,
    }) => {
      const { recipe } = await shareLabelledRecipe(user.id, user2.id);

      await trpc.recipes.updateRecipe({ id: recipe.id, labelIds: [] });

      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(2);
    });

    test("rejects a friend's rating that waited until the shared label was taken off", async ({
      trpc2,
      user,
      user2,
    }) => {
      const { label, recipe } = await createLabelledRecipe(user.id);
      await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
        labelId: label.id,
      });

      const { rating } = await prisma.$transaction(async (tx) => {
        await lockRecipes({ id: recipe.id }, tx);
        const rating = Promise.allSettled([
          trpc2.recipes.updateRecipe({ id: recipe.id, rating: 4 }),
        ]);
        await new Promise((resolve) => setTimeout(resolve, 500));
        await tx.recipeLabel.deleteMany({ where: { recipeId: recipe.id } });
        return { rating };
      });

      expect((await rating)[0].status).toEqual("rejected");
      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(0);
    });

    test("hides but keeps personal data when the shared label is merged away", async ({
      trpc,
      user,
      user2,
    }) => {
      const { label, recipe } = await shareLabelledRecipe(user.id, user2.id);
      const target = await prisma.label.create({ data: labelFactory(user.id) });
      const neverShared = await createLegacyRecipe(user.id);
      const mealPlanItem = await createMealPlanItem(user2.id, neverShared.id);

      await trpc.labels.mergeLabels({
        sourceId: label.id,
        targetId: target.id,
      });

      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(2);
      expect(await getMealPlanItemRecipeId(mealPlanItem.id)).toEqual(
        neverShared.id,
      );
    });

    test("keeps personal data when the shared label is merged into another shared label", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const { label, recipe } = await shareLabelledRecipe(user.id, user2.id);
      const mealPlanItem = await createMealPlanItem(user2.id, recipe.id);
      const target = await prisma.label.create({ data: labelFactory(user.id) });
      await prisma.recipeShare.create({
        data: recipeShareFactory({
          ownerUserId: user.id,
          recipientUserId: user2.id,
          labelId: target.id,
          canEdit: true,
        }),
      });

      await trpc.labels.mergeLabels({
        sourceId: label.id,
        targetId: target.id,
      });

      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(2);
      expect(await getMealPlanItemRecipeId(mealPlanItem.id)).toEqual(recipe.id);
      const { accessLevel } = await trpc2.recipes.getRecipe({ id: recipe.id });
      expect(accessLevel).toEqual("editor");
    });

    test("hides but keeps personal data when a shared label is deleted", async ({
      trpc,
      user,
      user2,
    }) => {
      const first = await shareLabelledRecipe(user.id, user2.id);
      const second = await createLabelledRecipe(user.id);
      await prisma.recipeShare.create({
        data: recipeShareFactory({
          ownerUserId: user.id,
          recipientUserId: user2.id,
          labelId: second.label.id,
        }),
      });
      await addPersonalRecipeData(user2.id, second.recipe.id);
      const neverShared = await createLegacyRecipe(user.id);
      const mealPlanItem = await createMealPlanItem(user2.id, neverShared.id);

      await trpc.labels.deleteLabel({ id: first.label.id });
      expect(await countPersonalRecipeData(user2.id, first.recipe.id)).toEqual(
        2,
      );
      expect(await countPersonalRecipeData(user2.id, second.recipe.id)).toEqual(
        2,
      );

      await trpc.labels.deleteLabels({ ids: [second.label.id] });
      expect(await countPersonalRecipeData(user2.id, second.recipe.id)).toEqual(
        2,
      );
      expect(await getMealPlanItemRecipeId(mealPlanItem.id)).toEqual(
        neverShared.id,
      );
    });

    test("ends shares in both directions and keeps personal data hidden when friends part", async ({
      trpc,
      user,
      user2,
    }) => {
      const { recipe } = await shareLabelledRecipe(user.id, user2.id);

      await trpc.users.deleteFriendship({ friendId: user2.id });

      expect(
        await prisma.recipeShare.count({ where: { ownerUserId: user.id } }),
      ).toEqual(0);
      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(2);
    });

    test("ends shares when a user is blocked", async ({
      trpc2,
      user,
      user2,
    }) => {
      const { recipe } = await shareLabelledRecipe(user.id, user2.id);

      await trpc2.users.blockUser({ userId: user.id });

      expect(
        await prisma.recipeShare.count({ where: { ownerUserId: user.id } }),
      ).toEqual(0);
      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(2);
    });
  });

  describe("labels", () => {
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
      ).rejects.toThrow("One or more recipes could not be found");
    });
  });
});
