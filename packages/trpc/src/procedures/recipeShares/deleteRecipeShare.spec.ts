import { prisma } from "@recipesage/prisma";
import { recipeFactory } from "@recipesage/util/server/general";
import {
  addPersonalRecipeData,
  countPersonalRecipeData,
  createSession,
  createCaller,
  createUser,
  shareWithFriend,
  test,
} from "../../testutils";

describe("deleteRecipeShare", () => {
  test("lets the recipient leave a share", async ({ trpc2, user, user2 }) => {
    const recipe = await prisma.recipe.create({ data: recipeFactory(user.id) });
    const recipeShare = await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user2.id,
      recipeId: recipe.id,
    });
    await addPersonalRecipeData(user2.id, recipe.id);

    await trpc2.recipeShares.deleteRecipeShare({ id: recipeShare.id });

    expect(
      await prisma.recipeShare.count({ where: { id: recipeShare.id } }),
    ).toEqual(0);
    expect(await countPersonalRecipeData(user2.id, recipe.id)).toEqual(0);
  });

  test("rejects a user who is not part of the share", async ({
    user,
    user2,
  }) => {
    const recipeShare = await shareWithFriend({
      ownerUserId: user.id,
      recipientUserId: user2.id,
    });
    const otherUser = await createUser();
    const session = await createSession(otherUser.id);
    const otherTrpc = createCaller({ session, language: "", ip: null });

    await expect(
      otherTrpc.recipeShares.deleteRecipeShare({ id: recipeShare.id }),
    ).rejects.toThrow("Share not found");

    await prisma.user.delete({ where: { id: otherUser.id } });
  });
});
