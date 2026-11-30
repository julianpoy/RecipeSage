import { test, anonymousTrpc } from "../../testutils";

describe("getPersonalAccessTokens", () => {
  describe("success", () => {
    test("returns only the caller's tokens without secrets", async ({
      trpc,
      trpc2,
    }) => {
      const mine = await trpc.personalAccessTokens.createPersonalAccessToken({
        name: "Mine",
        scopes: ["recipes:read"],
        expiresInDays: 30,
      });
      await trpc2.personalAccessTokens.createPersonalAccessToken({
        name: "Theirs",
        scopes: ["recipes:read"],
        expiresInDays: 30,
      });

      const tokens = await trpc.personalAccessTokens.getPersonalAccessTokens();

      expect(tokens.map((token) => token.id)).toEqual([
        mine.personalAccessToken.id,
      ]);
      expect(Object.keys(tokens[0]).sort()).toEqual([
        "createdAt",
        "expiresAt",
        "id",
        "lastUsedAt",
        "name",
        "scopes",
      ]);
    });
  });

  describe("error", () => {
    test("throws when the caller is not logged in", async () => {
      await expect(
        anonymousTrpc.personalAccessTokens.getPersonalAccessTokens(),
      ).rejects.toThrow("Must be logged in");
    });
  });
});
