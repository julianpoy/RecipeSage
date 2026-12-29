import { prisma } from "@recipesage/prisma";
import { test, anonymousTrpc } from "../../testutils";

describe("getMe", () => {
  describe("success", () => {
    test("returns the caller's profile", async ({ trpc, user }) => {
      const response = await trpc.users.getMe();

      expect(response.id).toEqual(user.id);
      expect(response.name).toEqual(user.name);
      expect(response.email).toEqual(user.email);
      expect(response.subscriptions).toEqual([]);
      expect(response.profileImages).toEqual([]);
      expect(response.hasPassword).toEqual(true);
    });

    test("reports when the caller has no password", async ({ trpc, user }) => {
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: null },
      });

      const response = await trpc.users.getMe();

      expect(response.hasPassword).toEqual(false);
    });
  });

  describe("error", () => {
    test("throws when the caller is not logged in", async () => {
      await expect(anonymousTrpc.users.getMe()).rejects.toThrow(
        "Must be logged in",
      );
    });
  });
});
