import { prisma } from "@recipesage/prisma";
import {
  hashPersonalAccessToken,
  PERSONAL_ACCESS_TOKEN_PREFIX,
  validatePersonalAccessToken,
} from "@recipesage/util/server/general";
import { test, anonymousTrpc } from "../../testutils";

describe("createPersonalAccessToken", () => {
  describe("success", () => {
    test("returns the token once and stores only its hash", async ({
      trpc,
      user,
    }) => {
      const result = await trpc.personalAccessTokens.createPersonalAccessToken({
        name: "Claude",
        scopes: ["recipes:read"],
        expiresInDays: 30,
      });

      expect(result.token.startsWith(PERSONAL_ACCESS_TOKEN_PREFIX)).toBe(true);
      expect(result.personalAccessToken.name).toEqual("Claude");
      expect(result.personalAccessToken.scopes).toEqual(["recipes:read"]);

      const stored = await prisma.personalAccessToken.findUniqueOrThrow({
        where: { id: result.personalAccessToken.id },
      });
      expect(stored.userId).toEqual(user.id);
      expect(stored.tokenHash).toEqual(hashPersonalAccessToken(result.token));
      expect(stored.tokenHash).not.toEqual(result.token);
    });

    test("sets the expiry from the chosen number of days", async ({ trpc }) => {
      const before = Date.now();
      const result = await trpc.personalAccessTokens.createPersonalAccessToken({
        name: "Claude",
        scopes: ["recipes:read"],
        expiresInDays: 90,
      });

      const expectedExpiry = before + 90 * 24 * 60 * 60 * 1000;
      expect(
        Math.abs(
          (result.personalAccessToken.expiresAt?.getTime() ?? 0) -
            expectedExpiry,
        ),
      ).toBeLessThan(60 * 60 * 1000 + 60 * 1000);
    });

    test("creates a token that never expires", async ({ trpc }) => {
      const result = await trpc.personalAccessTokens.createPersonalAccessToken({
        name: "Claude",
        scopes: ["recipes:read"],
        expiresInDays: null,
      });

      expect(result.personalAccessToken.expiresAt).toBeNull();
      expect(await validatePersonalAccessToken(result.token)).toMatchObject({
        id: result.personalAccessToken.id,
      });
    });

    test("stores scopes in a stable order without duplicates", async ({
      trpc,
    }) => {
      const result = await trpc.personalAccessTokens.createPersonalAccessToken({
        name: "Claude",
        scopes: ["shoppingLists:write", "recipes:read", "recipes:read"],
        expiresInDays: 30,
      });

      expect(result.personalAccessToken.scopes).toEqual([
        "recipes:read",
        "shoppingLists:write",
      ]);
    });
  });

  describe("error", () => {
    test("rejects an empty scope list", async ({ trpc }) => {
      await expect(
        trpc.personalAccessTokens.createPersonalAccessToken({
          name: "Claude",
          scopes: [],
          expiresInDays: 30,
        }),
      ).rejects.toThrow();
    });

    test("throws when the caller is not logged in", async () => {
      await expect(
        anonymousTrpc.personalAccessTokens.createPersonalAccessToken({
          name: "Claude",
          scopes: ["recipes:read"],
          expiresInDays: 30,
        }),
      ).rejects.toThrow("Must be logged in");
    });
  });
});
