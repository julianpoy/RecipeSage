import { prisma } from "@recipesage/prisma";
import { test } from "../../testutils";

describe("deletePersonalAccessToken", () => {
  describe("success", () => {
    test("deletes the caller's token", async ({ trpc }) => {
      const created = await trpc.personalAccessTokens.createPersonalAccessToken(
        {
          name: "Claude",
          scopes: ["recipes:read"],
          expiresInDays: 30,
        },
      );

      await trpc.personalAccessTokens.deletePersonalAccessToken({
        id: created.personalAccessToken.id,
      });

      const stored = await prisma.personalAccessToken.findUnique({
        where: { id: created.personalAccessToken.id },
      });
      expect(stored).toBeNull();
    });
  });

  describe("error", () => {
    test("does not delete another user's token", async ({ trpc, trpc2 }) => {
      const created = await trpc.personalAccessTokens.createPersonalAccessToken(
        {
          name: "Claude",
          scopes: ["recipes:read"],
          expiresInDays: 30,
        },
      );

      await expect(
        trpc2.personalAccessTokens.deletePersonalAccessToken({
          id: created.personalAccessToken.id,
        }),
      ).rejects.toThrow("Personal access token not found");

      const stored = await prisma.personalAccessToken.findUnique({
        where: { id: created.personalAccessToken.id },
      });
      expect(stored).not.toBeNull();
    });
  });
});
