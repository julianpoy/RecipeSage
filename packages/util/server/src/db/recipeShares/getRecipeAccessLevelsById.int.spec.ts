import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  prisma,
  RecipeShareAccessLevel,
  type Recipe,
  type User,
} from "@recipesage/prisma";
import {
  friendshipFactory,
  labelFactory,
  recipeFactory,
  recipeShareFactory,
  userFactory,
} from "../../general/factories";
import { getRecipeAccessLevelsById } from "./getRecipeAccessLevelsById";

describe("getRecipeAccessLevelsById", () => {
  let owner: User;
  let friend: User;
  let labeled: Recipe;
  let other: Recipe;
  let labelId: string;

  beforeEach(async () => {
    owner = await prisma.user.create({ data: userFactory() });
    friend = await prisma.user.create({ data: userFactory() });
    await prisma.friendship.createMany({
      data: friendshipFactory(owner.id, friend.id),
    });
    labelId = (
      await prisma.label.create({
        data: labelFactory(owner.id),
      })
    ).id;
    labeled = await prisma.recipe.create({
      data: {
        ...recipeFactory(owner.id),
        recipeLabels: { create: { labelId } },
      },
    });
    other = await prisma.recipe.create({ data: recipeFactory(owner.id) });
  });

  afterEach(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [owner.id, friend.id] } },
    });
  });

  const share = (
    target: { labelId?: string; recipeId?: string },
    accessLevel: RecipeShareAccessLevel,
  ) =>
    prisma.recipeShare.create({
      data: recipeShareFactory({
        ownerUserId: owner.id,
        recipientUserId: friend.id,
        accessLevel,
        ...target,
      }),
    });

  const getAccessLevels = async (userId: string) => {
    const accessLevelsById = await getRecipeAccessLevelsById(userId, [
      labeled.id,
      other.id,
    ]);
    return [labeled.id, other.id].map((id) => accessLevelsById.get(id));
  };

  it("returns OWNER for own recipes and PUBLIC for recipes that are not shared", async () => {
    expect(await getAccessLevels(owner.id)).toEqual(["OWNER", "OWNER"]);
    expect(await getAccessLevels(friend.id)).toEqual(["PUBLIC", "PUBLIC"]);
  });

  it("returns nothing for a recipe that does not exist", async () => {
    const id = "00000000-0c70-4718-aacc-05add19096b5";

    expect((await getRecipeAccessLevelsById(owner.id, [id])).has(id)).toEqual(
      false,
    );
  });

  it("applies a share of one recipe or one label only to those recipes", async () => {
    await share({ recipeId: other.id }, "VIEWER");
    expect(await getAccessLevels(friend.id)).toEqual(["PUBLIC", "VIEWER"]);

    await share({ labelId }, "EDITOR");
    expect(await getAccessLevels(friend.id)).toEqual(["EDITOR", "VIEWER"]);
  });

  it("uses the highest access level when several shares include a recipe", async () => {
    await share({}, "VIEWER");
    await share({ labelId }, "EDITOR");

    expect(await getAccessLevels(friend.id)).toEqual(["EDITOR", "VIEWER"]);
  });

  it("ends a share when one side of the friendship is deleted", async () => {
    await share({}, "EDITOR");
    await prisma.friendship.deleteMany({ where: { userId: friend.id } });

    expect(
      await prisma.recipeShare.count({ where: { ownerUserId: owner.id } }),
    ).toEqual(0);
    expect(await getAccessLevels(friend.id)).toEqual(["PUBLIC", "PUBLIC"]);
  });
});
