import { prisma } from "@recipesage/prisma";
import {
  profileItemFactory,
  recipeFactory,
} from "@recipesage/util/server/general";
import { test, anonymousTrpc, createFriendship } from "../../testutils";

describe("getVisibleUserProfileItemsV2", () => {
  describe("success", () => {
    test("returns public items to an anonymous caller", async ({ user }) => {
      await prisma.user.update({
        where: { id: user.id },
        data: { enableProfile: true },
      });
      await prisma.profileItem.createMany({
        data: [
          profileItemFactory({
            userId: user.id,
            type: "all-recipes",
            visibility: "public",
          }),
          profileItemFactory({
            userId: user.id,
            type: "all-recipes",
            visibility: "public",
          }),
        ],
      });

      const items = await anonymousTrpc.users.getVisibleUserProfileItemsV2({
        userId: user.id,
      });

      expect(items).toHaveLength(2);
    });

    test("returns public items to a logged-in user", async ({
      trpc,
      user2,
    }) => {
      await prisma.user.update({
        where: { id: user2.id },
        data: { enableProfile: true },
      });
      await prisma.profileItem.createMany({
        data: [
          profileItemFactory({
            userId: user2.id,
            type: "all-recipes",
            visibility: "public",
          }),
          profileItemFactory({
            userId: user2.id,
            type: "all-recipes",
            visibility: "public",
          }),
        ],
      });

      const items = await trpc.users.getVisibleUserProfileItemsV2({
        userId: user2.id,
      });

      expect(items).toHaveLength(2);
    });

    test("returns all of the caller's own items", async ({ trpc, user }) => {
      await prisma.profileItem.createMany({
        data: [
          profileItemFactory({
            userId: user.id,
            type: "all-recipes",
            visibility: "public",
          }),
          profileItemFactory({
            userId: user.id,
            type: "all-recipes",
            visibility: "public",
          }),
        ],
      });

      const items = await trpc.users.getVisibleUserProfileItemsV2({
        userId: user.id,
      });

      expect(items).toHaveLength(2);
    });

    test("orders items by their order field", async ({ trpc, user }) => {
      await prisma.profileItem.createMany({
        data: [
          {
            ...profileItemFactory({
              userId: user.id,
              type: "all-recipes",
              visibility: "public",
            }),
            title: "second",
            order: 1,
          },
          {
            ...profileItemFactory({
              userId: user.id,
              type: "all-recipes",
              visibility: "public",
            }),
            title: "first",
            order: 0,
          },
        ],
      });

      const items = await trpc.users.getVisibleUserProfileItemsV2({
        userId: user.id,
      });

      expect(items.map((item) => item.title)).toEqual(["first", "second"]);
    });

    test("includes the recipe with its images for recipe items", async ({
      trpc,
      user,
    }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });
      const image = await prisma.image.create({
        data: {
          userId: user.id,
          location: "https://example.com/image.jpg",
          key: "example-key",
          json: {},
        },
      });
      await prisma.recipeImage.create({
        data: { recipeId: recipe.id, imageId: image.id, order: 0 },
      });
      await prisma.profileItem.create({
        data: profileItemFactory({
          userId: user.id,
          type: "recipe",
          visibility: "public",
          recipeId: recipe.id,
        }),
      });

      const items = await trpc.users.getVisibleUserProfileItemsV2({
        userId: user.id,
      });

      expect(items[0].recipe?.id).toEqual(recipe.id);
      expect(items[0].recipe?.recipeImages[0]?.image?.location).toEqual(
        image.location,
      );
      expect(items[0].label).toEqual(null);
    });

    test("returns the owner's own items even when their profile is disabled", async ({
      trpc,
      user,
    }) => {
      await prisma.profileItem.create({
        data: profileItemFactory({
          userId: user.id,
          type: "all-recipes",
          visibility: "public",
        }),
      });

      const items = await trpc.users.getVisibleUserProfileItemsV2({
        userId: user.id,
      });

      expect(items).toHaveLength(1);
    });
  });

  describe("privacy", () => {
    test("returns no items for a disabled profile viewed by another user", async ({
      trpc,
      user2,
    }) => {
      await prisma.profileItem.create({
        data: profileItemFactory({
          userId: user2.id,
          type: "all-recipes",
          visibility: "public",
        }),
      });

      const items = await trpc.users.getVisibleUserProfileItemsV2({
        userId: user2.id,
      });

      expect(items).toEqual([]);
    });

    test("never returns an old friends-only item, also when the profile is turned on again", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      await prisma.profileItem.create({
        data: profileItemFactory({
          userId: user.id,
          type: "all-recipes",
          visibility: "friends-only",
        }),
      });
      await prisma.recipe.create({ data: recipeFactory(user.id) });
      await createFriendship(user.id, user2.id);

      for (const enableProfile of [false, true]) {
        await trpc.users.updateMyProfileV2({ enableProfile });

        for (const caller of [trpc, trpc2, anonymousTrpc]) {
          expect(
            await caller.users.getVisibleUserProfileItemsV2({
              userId: user.id,
            }),
          ).toEqual([]);
        }
        expect(await trpc2.recipes.getSyncRecipesManifestV1()).toEqual([]);
      }
      expect(
        await prisma.profileItem.count({ where: { userId: user.id } }),
      ).toEqual(1);
    });

    test("returns no items for a disabled profile viewed anonymously", async ({
      user,
    }) => {
      await prisma.profileItem.create({
        data: profileItemFactory({
          userId: user.id,
          type: "all-recipes",
          visibility: "public",
        }),
      });

      const items = await anonymousTrpc.users.getVisibleUserProfileItemsV2({
        userId: user.id,
      });

      expect(items).toEqual([]);
    });
  });
});
