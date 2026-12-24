import { prisma } from "@recipesage/prisma";
import { profileItemFactory } from "@recipesage/util/server/general";
import { test } from "../../testutils";

describe("updateMyProfileV2", () => {
  describe("success", () => {
    test("replaces public items and keeps friends-only items of older apps", async ({
      trpc,
      user,
    }) => {
      await prisma.profileItem.createMany({
        data: (["public", "friends-only"] as const).map((visibility) => ({
          ...profileItemFactory({
            userId: user.id,
            type: "all-recipes",
            visibility,
          }),
          title: visibility,
        })),
      });

      await trpc.users.updateMyProfileV2({
        profileItems: [
          { title: "New", type: "all-recipes", visibility: "public" },
        ],
      });

      const items = await prisma.profileItem.findMany({
        where: { userId: user.id },
        orderBy: { title: "asc" },
      });
      expect(items.map((item) => item.title)).toEqual(["friends-only", "New"]);
      expect(
        await prisma.recipeShare.count({ where: { ownerUserId: user.id } }),
      ).toEqual(0);
    });
  });
});
