import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma, type User } from "@recipesage/prisma";
import {
  friendshipFactory,
  profileItemFactory,
  recipeFactory,
  recipeShareFactory,
  userFactory,
} from "@recipesage/util/server/general";

import { migrateRemainingRatingsSharesAndFriendships } from "./migrateRemainingRatingsSharesAndFriendships";

const ROLLBACK_MESSAGE = "Undo the changes of this test";

describe("migrateRemainingRatingsSharesAndFriendships", () => {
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
    const [{ date: migratedAt }] = await prisma.$queryRaw<
      { date: Date }[]
    >`SELECT "started_at" - INTERVAL '1 second' AS "date" FROM "_prisma_migrations" WHERE "migration_name" = '20261224210000_copy_ratings_and_last_made_dates'`;
    const [{ date: sharedAt }] = await prisma.$queryRaw<
      { date: Date }[]
    >`SELECT "started_at" - INTERVAL '1 second' AS "date" FROM "_prisma_migrations" WHERE "migration_name" = '20261223013534_share_friends_only_profile_items'`;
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
        await migrateRemainingRatingsSharesAndFriendships(tx);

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

  it("creates friendships with the people who share a list or a meal plan", async () => {
    const [listUser, planUser, blockedUser] = await Promise.all(
      Array.from({ length: 3 }, () =>
        prisma.user.create({ data: userFactory() }),
      ),
    );
    await prisma.shoppingList.create({
      data: {
        title: "List",
        userId: owner.id,
        collaboratorUsers: {
          create: [{ userId: listUser.id }, { userId: blockedUser.id }],
        },
      },
    });
    await prisma.mealPlan.create({
      data: {
        title: "Plan",
        userId: planUser.id,
        collaboratorUsers: { create: { userId: owner.id } },
      },
    });
    await prisma.userBlock.create({
      data: { blockerUserId: blockedUser.id, blockedUserId: owner.id },
    });

    await expect(
      prisma.$transaction(async (tx) => {
        await migrateRemainingRatingsSharesAndFriendships(tx);

        const friendships = await tx.friendship.findMany({
          where: { sharesFriendsOnlyItemsWhenAccepted: false },
        });
        const isOfOwner = ({
          userId,
          friendId,
        }: (typeof friendships)[number]) =>
          [userId, friendId].includes(owner.id);
        expect(
          friendships
            .filter(isOfOwner)
            .map(({ userId, friendId }) => `${userId} ${friendId}`)
            .sort(),
        ).toEqual(
          [listUser.id, planUser.id]
            .flatMap((id) => [`${owner.id} ${id}`, `${id} ${owner.id}`])
            .sort(),
        );

        throw new Error(ROLLBACK_MESSAGE);
      }),
    ).rejects.toThrow(ROLLBACK_MESSAGE);

    await prisma.user.deleteMany({
      where: { id: { in: [listUser.id, planUser.id, blockedUser.id] } },
    });
  });

  it("shares older friends-only items only with friends that both added each other in an older app after the migrations", async () => {
    const createdAt = new Date("2026-01-01");
    const [acceptedLater, notAccepted, addedInNewerApp, sharesList] =
      await Promise.all(
        Array.from({ length: 4 }, () =>
          prisma.user.create({ data: userFactory() }),
        ),
      );
    await prisma.friendship.createMany({
      data: [
        { userId: owner.id, friendId: acceptedLater.id, createdAt },
        { userId: acceptedLater.id, friendId: owner.id },
        { userId: owner.id, friendId: notAccepted.id },
        {
          userId: owner.id,
          friendId: addedInNewerApp.id,
          sharesFriendsOnlyItemsWhenAccepted: false,
        },
        { userId: addedInNewerApp.id, friendId: owner.id },
        { userId: owner.id, friendId: sharesList.id, createdAt },
        {
          userId: sharesList.id,
          friendId: owner.id,
          sharesFriendsOnlyItemsWhenAccepted: false,
        },
      ],
    });
    await prisma.profileItem.create({
      data: {
        ...profileItemFactory({
          userId: owner.id,
          type: "all-recipes",
          visibility: "friends-only",
        }),
        createdAt,
      },
    });

    await expect(
      prisma.$transaction(async (tx) => {
        await migrateRemainingRatingsSharesAndFriendships(tx);

        const recipeShares = await tx.recipeShare.findMany({
          where: { ownerUserId: owner.id },
        });
        expect(
          recipeShares.map(({ recipientUserId }) => recipientUserId),
        ).toEqual([acceptedLater.id]);

        await tx.profileItem.updateMany({
          where: { userId: owner.id },
          data: { createdAt: new Date() },
        });
        await migrateRemainingRatingsSharesAndFriendships(tx);
        const sharesOfNewItem = await tx.recipeShare.findMany({
          where: { ownerUserId: owner.id },
        });
        expect(
          sharesOfNewItem.map(({ recipientUserId }) => recipientUserId).sort(),
        ).toEqual(
          [
            friend.id,
            acceptedLater.id,
            addedInNewerApp.id,
            sharesList.id,
          ].sort(),
        );

        throw new Error(ROLLBACK_MESSAGE);
      }),
    ).rejects.toThrow(ROLLBACK_MESSAGE);

    await prisma.user.deleteMany({
      where: {
        id: {
          in: [
            acceptedLater.id,
            notAccepted.id,
            addedInNewerApp.id,
            sharesList.id,
          ],
        },
      },
    });
  });
});
