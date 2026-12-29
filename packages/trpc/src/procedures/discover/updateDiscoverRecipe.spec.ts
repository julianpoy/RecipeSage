import { prisma, DiscoverApprovalState } from "@recipesage/prisma";
import {
  discoverRecipeFactory,
  discoverRecipeContentFactory,
} from "@recipesage/util/server/general";
import { test, createActiveSubscription, createImage } from "../../testutils";

const { enqueueImageDeletionMock, enqueueJobMock } = vi.hoisted(() => ({
  enqueueImageDeletionMock: vi.fn().mockResolvedValue(undefined),
  enqueueJobMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@recipesage/util/server/general", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@recipesage/util/server/general")>();
  return {
    ...actual,
    enqueueImageDeletion: enqueueImageDeletionMock,
    enqueueJob: enqueueJobMock,
  };
});

describe("updateDiscoverRecipe", () => {
  beforeEach(() => {
    enqueueImageDeletionMock.mockClear();
    enqueueJobMock.mockClear();
  });

  describe("success", () => {
    test("updates content, resets to pending, and enqueues moderation", async ({
      trpc,
      user,
    }) => {
      await createActiveSubscription(user.id);
      const recipe = await prisma.discoverRecipe.create({
        data: discoverRecipeFactory(user.id),
      });

      const content = discoverRecipeContentFactory();
      await trpc.discover.updateDiscoverRecipe({
        id: recipe.id,
        content,
        language: "fr",
        imageIds: [],
        linkedDiscoverRecipeIds: [],
      });

      const updated = await prisma.discoverRecipe.findUnique({
        where: { id: recipe.id },
      });
      expect(updated?.title).toEqual(content.title);
      expect(updated?.language).toEqual("fr");
      expect(updated?.approvalState).toEqual(DiscoverApprovalState.PENDING);
      expect(updated?.modifiedAt).not.toBeNull();
      expect(enqueueJobMock).toHaveBeenCalledWith(
        {
          discoverModeration: { discoverRecipeId: recipe.id },
        },
        {
          attempts: 3,
          backoff: {
            type: "exponential",
            delay: 5000,
          },
        },
      );
    });

    test("enqueues only the removed images for deletion", async ({
      trpc,
      user,
    }) => {
      const keptImage = await createImage(user.id);
      const removedImage = await createImage(user.id);
      const recipe = await prisma.discoverRecipe.create({
        data: {
          ...discoverRecipeFactory(user.id),
          discoverRecipeImages: {
            createMany: {
              data: [
                { imageId: keptImage.id, order: 0 },
                { imageId: removedImage.id, order: 1 },
              ],
            },
          },
        },
      });

      await trpc.discover.updateDiscoverRecipe({
        id: recipe.id,
        content: discoverRecipeContentFactory(),
        language: "en",
        imageIds: [keptImage.id],
        linkedDiscoverRecipeIds: [],
      });

      expect(enqueueImageDeletionMock).toHaveBeenCalledWith(
        [removedImage.id],
        user.id,
      );
    });

    test("keeps a moderator shadowbanned recipe shadowbanned and skips moderation", async ({
      trpc,
      user,
    }) => {
      await createActiveSubscription(user.id);
      const recipe = await prisma.discoverRecipe.create({
        data: {
          ...discoverRecipeFactory(user.id),
          approvalState: DiscoverApprovalState.MODERATOR_SHADOWBANNED,
        },
      });

      const content = discoverRecipeContentFactory();
      await trpc.discover.updateDiscoverRecipe({
        id: recipe.id,
        content,
        language: "en",
        imageIds: [],
        linkedDiscoverRecipeIds: [],
      });

      const updated = await prisma.discoverRecipe.findUnique({
        where: { id: recipe.id },
      });
      expect(updated?.title).toEqual(content.title);
      expect(updated?.approvalState).toEqual(
        DiscoverApprovalState.MODERATOR_SHADOWBANNED,
      );
      expect(enqueueJobMock).not.toHaveBeenCalled();
    });

    test("adds and removes links across edits", async ({ trpc, user }) => {
      await createActiveSubscription(user.id);
      const recipe = await prisma.discoverRecipe.create({
        data: discoverRecipeFactory(user.id),
      });
      const targetA = await prisma.discoverRecipe.create({
        data: discoverRecipeFactory(user.id),
      });
      const targetB = await prisma.discoverRecipe.create({
        data: discoverRecipeFactory(user.id),
      });

      await trpc.discover.updateDiscoverRecipe({
        id: recipe.id,
        content: discoverRecipeContentFactory(),
        language: "en",
        imageIds: [],
        linkedDiscoverRecipeIds: [targetA.id],
      });
      let links = await prisma.discoverRecipeLink.findMany({
        where: { discoverRecipeId: recipe.id },
      });
      expect(links.map((link) => link.linkedDiscoverRecipeId)).toEqual([
        targetA.id,
      ]);

      await trpc.discover.updateDiscoverRecipe({
        id: recipe.id,
        content: discoverRecipeContentFactory(),
        language: "en",
        imageIds: [],
        linkedDiscoverRecipeIds: [targetB.id],
      });
      links = await prisma.discoverRecipeLink.findMany({
        where: { discoverRecipeId: recipe.id },
      });
      expect(links.map((link) => link.linkedDiscoverRecipeId)).toEqual([
        targetB.id,
      ]);
    });

    test("ignores a self link", async ({ trpc, user }) => {
      await createActiveSubscription(user.id);
      const recipe = await prisma.discoverRecipe.create({
        data: discoverRecipeFactory(user.id),
      });

      await trpc.discover.updateDiscoverRecipe({
        id: recipe.id,
        content: discoverRecipeContentFactory(),
        language: "en",
        imageIds: [],
        linkedDiscoverRecipeIds: [recipe.id],
      });

      const links = await prisma.discoverRecipeLink.findMany({
        where: { discoverRecipeId: recipe.id },
      });
      expect(links).toHaveLength(0);
    });
  });

  describe("error", () => {
    test("rejects a recipe the caller does not own", async ({
      trpc,
      user,
      user2,
    }) => {
      await createActiveSubscription(user.id);
      const recipe = await prisma.discoverRecipe.create({
        data: discoverRecipeFactory(user2.id),
      });

      await expect(
        trpc.discover.updateDiscoverRecipe({
          id: recipe.id,
          content: discoverRecipeContentFactory(),
          language: "en",
          imageIds: [],
          linkedDiscoverRecipeIds: [],
        }),
      ).rejects.toThrow("Could not find that discover recipe");
    });

    test.for(["ingredients", "instructions"])(
      "rejects blank %s",
      async (field, { trpc, user }) => {
        await createActiveSubscription(user.id);
        const recipe = await prisma.discoverRecipe.create({
          data: discoverRecipeFactory(user.id),
        });

        await expect(
          trpc.discover.updateDiscoverRecipe({
            id: recipe.id,
            content: {
              ...discoverRecipeContentFactory(),
              [field]: " \n ",
            },
            language: "en",
            imageIds: [],
            linkedDiscoverRecipeIds: [],
          }),
        ).rejects.toThrow(field);
      },
    );

    test("rejects a nonexistent linked recipe", async ({ trpc, user }) => {
      await createActiveSubscription(user.id);
      const recipe = await prisma.discoverRecipe.create({
        data: discoverRecipeFactory(user.id),
      });

      await expect(
        trpc.discover.updateDiscoverRecipe({
          id: recipe.id,
          content: discoverRecipeContentFactory(),
          language: "en",
          imageIds: [],
          linkedDiscoverRecipeIds: ["00000000-0c70-4718-aacc-05add19096b5"],
        }),
      ).rejects.toThrow("linked recipes could not be found");
    });
  });
});
