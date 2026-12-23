import { prisma } from "@recipesage/prisma";
import { labelFactory, recipeFactory } from "@recipesage/util/server/general";
import {
  addPersonalRecipeData,
  anonymousTrpc,
  countPersonalRecipeData,
  createActiveSubscription,
  createLegacyRecipe,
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
          rating: 5,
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

      const forOwner = await trpc.recipes.getRecipe({ id: recipe.id });
      expect(forOwner.accessLevel).toEqual("owner");
      expect(forOwner.rating).toEqual(5);
      expect(forOwner.recipeLabels.map((el) => el.label.id)).toEqual([
        ownerLabel.id,
      ]);

      const forVisitor = await anonymousTrpc.recipes.getRecipe({
        id: recipe.id,
      });
      expect(forVisitor.accessLevel).toEqual("none");
      expect(forVisitor.recipeLabels.map((el) => el.label.id)).toEqual([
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
          rating: 5,
          lastMadeAt: new Date("2026-03-01"),
          recipeLabels: { create: { labelId: ownerLabel.id } },
        },
      });
      const own = await prisma.recipe.create({
        data: {
          ...recipeFactory(user2.id),
          rating: 4,
          lastMadeAt: new Date("2026-02-01"),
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
          ratings: [5],
        }),
      ).toEqual([shared.id]);
    });
  });

  describe("editing", () => {
    test("lets an editor change the content without changing the owner's data", async ({
      trpc2,
      user,
      user2,
    }) => {
      const ownerLabel = await prisma.label.create({
        data: labelFactory(user.id),
      });
      const recipe = await createLegacyRecipe(user.id, [ownerLabel.id]);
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
      expect(updated.rating).toEqual(recipe.rating);
      expect(updated.lastMadeAt).toBeNull();
      expect(updated.updatedAt).not.toEqual(legacyRecipeDate);
      expect(updated.recipeLabels.map((el) => el.labelId).sort()).toEqual(
        [ownerLabel.id, editorLabel.id].sort(),
      );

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
      expect(updated.rating).toEqual(1);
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

      await trpc.recipes.updateRecipe({
        id: recipe.id,
        rating: 4,
        expectedUpdatedAt,
      });
      await trpc2.recipes.updateRecipe({
        id: recipe.id,
        title: "First",
        expectedUpdatedAt,
      });

      await expect(
        trpc.recipes.updateRecipe({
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
    const shareLabelledRecipe = async (
      ownerUserId: string,
      recipientUserId: string,
    ) => {
      const label = await prisma.label.create({
        data: labelFactory(ownerUserId),
      });
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(ownerUserId),
          recipeLabels: { create: { labelId: label.id } },
        },
      });
      await shareWithFriend({
        ownerUserId,
        recipientUserId,
        labelId: label.id,
      });
      await addPersonalRecipeData(recipientUserId, recipe.id);
      return { label, recipe };
    };

    test("removes personal data when the owner takes the shared label off", async ({
      trpc,
      user,
      user2,
    }) => {
      const { recipe } = await shareLabelledRecipe(user.id, user2.id);

      await trpc.recipes.updateRecipe({ id: recipe.id, labelIds: [] });

      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(0);
    });

    test("removes personal data when the shared label is merged away", async ({
      trpc,
      user,
      user2,
    }) => {
      const { label, recipe } = await shareLabelledRecipe(user.id, user2.id);
      const target = await prisma.label.create({ data: labelFactory(user.id) });

      await trpc.labels.mergeLabels({
        sourceId: label.id,
        targetId: target.id,
      });

      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(0);
    });

    test("ends shares and removes personal data in both directions when friends part", async ({
      trpc,
      user,
      user2,
    }) => {
      const { recipe } = await shareLabelledRecipe(user.id, user2.id);

      await trpc.users.deleteFriendship({ friendId: user2.id });

      expect(
        await prisma.recipeShare.count({ where: { ownerUserId: user.id } }),
      ).toEqual(0);
      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(0);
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
      expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(0);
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
