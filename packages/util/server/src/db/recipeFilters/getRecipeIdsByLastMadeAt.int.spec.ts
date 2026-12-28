import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { prisma, type User } from "@recipesage/prisma";
import { recipeFactory, userFactory } from "../../general/factories";
import { getRecipeIdsByLastMadeAt } from "./getRecipeIdsByLastMadeAt";

describe("getRecipeIdsByLastMadeAt", () => {
  let user: User;

  beforeEach(async () => {
    user = await prisma.user.create({ data: userFactory() });
  });

  afterEach(async () => {
    await prisma.user.delete({ where: { id: user.id } });
  });

  const createRecipe = async (lastMadeAt?: string) => {
    const recipe = await prisma.recipe.create({
      data: {
        ...recipeFactory(user.id),
        recipePersonalDetails: lastMadeAt
          ? {
              create: { userId: user.id, lastMadeAt: new Date(lastMadeAt) },
            }
          : undefined,
      },
    });
    return recipe.id;
  };

  const getIds = (
    orderDirection: "asc" | "desc",
    page: { offset: number; limit: number } = { offset: 0, limit: 10 },
  ) =>
    getRecipeIdsByLastMadeAt({
      constraints: { sessionUserId: user.id, userIds: [user.id] },
      orderDirection,
      ...page,
    });

  it("sorts by the last made date and puts recipes without one last", async () => {
    const never = await createRecipe();
    const older = await createRecipe("2026-01-01");
    const newer = await createRecipe("2026-02-01");

    expect(await getIds("asc")).toEqual([older, newer, never]);
    expect(await getIds("desc")).toEqual([newer, older, never]);
  });

  it("returns one page and keeps the order stable for equal dates", async () => {
    const ids = [
      await createRecipe("2026-01-01"),
      await createRecipe("2026-01-01"),
      await createRecipe("2026-01-01"),
    ].sort();

    expect(await getIds("asc", { offset: 0, limit: 2 })).toEqual(
      ids.slice(0, 2),
    );
    expect(await getIds("asc", { offset: 2, limit: 2 })).toEqual(ids.slice(2));
  });

  it("returns nothing when the user cannot see any recipes", async () => {
    await createRecipe("2026-01-01");

    expect(
      await getRecipeIdsByLastMadeAt({
        constraints: { userIds: [user.id] },
        orderDirection: "asc",
        offset: 0,
        limit: 10,
      }),
    ).toEqual([]);
  });
});
