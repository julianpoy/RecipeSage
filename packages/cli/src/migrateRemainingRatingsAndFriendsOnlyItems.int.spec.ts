import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma, type User } from "@recipesage/prisma";
import {
  friendshipFactory,
  profileItemFactory,
  recipeFactory,
  recipeShareFactory,
  userFactory,
} from "@recipesage/util/server/general";

import { migrateRemainingRatingsAndFriendsOnlyItems } from "./migrateRemainingRatingsAndFriendsOnlyItems";

const ROLLBACK_MESSAGE = "Undo the changes of this test";

describe("migrateRemainingRatingsAndFriendsOnlyItems", () => {
  let owner: User;
  let friend: User;

  beforeEach(async () => {
    owner = await prisma.user.create({
      data: { ...userFactory(), enableProfile: true },
    });
    friend = await prisma.user.create({ data: userFactory() });
    await prisma.friendship.createMany({
      data: friendshipFactory(owner.id, friend.id).map((friendship) => ({
        ...friendship,
        createdAt: new Date("2026-01-01"),
      })),
    });
  });

  afterEach(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [owner.id, friend.id] } },
    });
  });

  it("copies ratings and friends-only items that changed after the migrations", async () => {
    const [{ finished_at: migratedAt }] = await prisma.$queryRaw<
      { finished_at: Date }[]
    >`SELECT "finished_at" FROM "_prisma_migrations" WHERE "migration_name" = '20261224210000_copy_ratings_and_last_made_dates'`;
    const [{ finished_at: sharedAt }] = await prisma.$queryRaw<
      { finished_at: Date }[]
    >`SELECT "finished_at" FROM "_prisma_migrations" WHERE "migration_name" = '20261223013534_share_friends_only_profile_items'`;
    const createRecipe = async (copiedRating?: number) =>
      prisma.recipe.create({
        data: {
          ...recipeFactory(owner.id),
          syncUpdatedAt: migratedAt,
          recipePersonalDetails: copiedRating
            ? {
                create: {
                  userId: owner.id,
                  rating: copiedRating,
                  createdAt: migratedAt,
                  updatedAt: migratedAt,
                },
              }
            : undefined,
        },
      });
    const [changed, cleared, added, changedOnNewServer] = [
      await createRecipe(2),
      await createRecipe(2),
      await createRecipe(),
      await createRecipe(2),
    ];
    await prisma.recipePersonalDetails.updateMany({
      where: { recipeId: changedOnNewServer.id },
      data: { rating: 5 },
    });
    for (const [recipeId, rating] of [
      [changed.id, 4],
      [added.id, 3],
      [changedOnNewServer.id, 1],
    ] as const) {
      await prisma.$executeRaw`UPDATE "Recipes" SET "rating" = ${rating} WHERE "id" = ${recipeId}::uuid`;
    }
    await prisma.recipeShare.create({
      data: {
        ...recipeShareFactory({
          ownerUserId: owner.id,
          recipientUserId: friend.id,
          recipeId: changed.id,
        }),
        createdAt: sharedAt,
      },
    });
    await prisma.profileItem.create({
      data: {
        ...profileItemFactory({
          userId: owner.id,
          type: "recipe",
          visibility: "friends-only",
        }),
        recipeId: added.id,
      },
    });
    await prisma.profileItem.create({
      data: {
        ...profileItemFactory({
          userId: owner.id,
          type: "recipe",
          visibility: "friends-only",
        }),
        recipeId: cleared.id,
        createdAt: new Date("2026-01-01"),
      },
    });

    await expect(
      prisma.$transaction(async (tx) => {
        await migrateRemainingRatingsAndFriendsOnlyItems(tx);

        const personalDetails = await tx.recipePersonalDetails.findMany({
          where: { userId: owner.id },
        });
        expect(
          new Map(
            personalDetails.map(({ recipeId, rating }) => [recipeId, rating]),
          ),
        ).toEqual(
          new Map([
            [changed.id, 4],
            [cleared.id, null],
            [added.id, 3],
            [changedOnNewServer.id, 5],
          ]),
        );
        expect(
          await tx.recipeShare.findMany({ where: { ownerUserId: owner.id } }),
        ).toMatchObject([{ recipientUserId: friend.id, recipeId: added.id }]);
        const { syncUpdatedAt } = await tx.recipe.findUniqueOrThrow({
          where: { id: changed.id },
        });
        expect(syncUpdatedAt.getTime()).toBeGreaterThan(migratedAt.getTime());

        throw new Error(ROLLBACK_MESSAGE);
      }),
    ).rejects.toThrow(ROLLBACK_MESSAGE);
  });
});
