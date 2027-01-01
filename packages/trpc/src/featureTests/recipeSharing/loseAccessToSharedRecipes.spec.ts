import { prisma } from "@recipesage/prisma";
import {
  labelFactory,
  recipeShareFactory,
} from "@recipesage/util/server/general";
import {
  addPersonalRecipeData,
  countPersonalRecipeData,
  createLabelledRecipe,
  expectRecipeNotSharedWith,
  shareWithFriend,
  test,
} from "../../testutils";

describe("losing access to shared recipes", () => {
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
    trpc2,
    user,
    user2,
  }) => {
    const { recipe } = await shareLabelledRecipe(user.id, user2.id);

    await trpc.recipes.updateRecipe({ id: recipe.id, labelIds: [] });

    await expectRecipeNotSharedWith(trpc2, recipe.id);
    expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(2);
  });

  test("hides but keeps personal data when the shared label is merged away", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    const { label, recipe } = await shareLabelledRecipe(user.id, user2.id);
    const target = await prisma.label.create({ data: labelFactory(user.id) });

    await trpc.labels.mergeLabels({
      sourceId: label.id,
      targetId: target.id,
    });

    await expectRecipeNotSharedWith(trpc2, recipe.id);
    expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(2);
  });

  test("keeps personal data when the shared label is merged into another shared label", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    const { label, recipe } = await shareLabelledRecipe(user.id, user2.id);
    const target = await prisma.label.create({ data: labelFactory(user.id) });
    await prisma.recipeShare.create({
      data: recipeShareFactory({
        ownerUserId: user.id,
        recipientUserId: user2.id,
        labelId: target.id,
        accessLevel: "EDITOR",
      }),
    });

    await trpc.labels.mergeLabels({
      sourceId: label.id,
      targetId: target.id,
    });

    expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(2);
    const { accessLevel } = await trpc2.recipes.getRecipe({ id: recipe.id });
    expect(accessLevel).toEqual("EDITOR");
  });

  test("hides but keeps personal data when a shared label is deleted", async ({
    trpc,
    trpc2,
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

    await trpc.labels.deleteLabel({ id: first.label.id });
    await expectRecipeNotSharedWith(trpc2, first.recipe.id);
    expect(await countPersonalRecipeData(user2.id, first.recipe.id)).toEqual(2);
    expect(await countPersonalRecipeData(user2.id, second.recipe.id)).toEqual(
      2,
    );

    await trpc.labels.deleteLabels({ ids: [second.label.id] });
    await expectRecipeNotSharedWith(trpc2, second.recipe.id);
    expect(await countPersonalRecipeData(user2.id, second.recipe.id)).toEqual(
      2,
    );
  });

  test("ends shares in both directions and keeps personal data hidden when friends part", async ({
    trpc,
    trpc2,
    user,
    user2,
  }) => {
    const { recipe } = await shareLabelledRecipe(user.id, user2.id);

    await trpc.users.deleteFriendship({ friendId: user2.id });

    await expectRecipeNotSharedWith(trpc2, recipe.id);
    expect(
      await prisma.recipeShare.count({ where: { ownerUserId: user.id } }),
    ).toEqual(0);
    expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(2);
  });

  test("ends shares when a user is blocked", async ({ trpc2, user, user2 }) => {
    const { recipe } = await shareLabelledRecipe(user.id, user2.id);

    await trpc2.users.blockUser({ userId: user.id });

    await expectRecipeNotSharedWith(trpc2, recipe.id);
    expect(
      await prisma.recipeShare.count({ where: { ownerUserId: user.id } }),
    ).toEqual(0);
    expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(2);
  });
});
