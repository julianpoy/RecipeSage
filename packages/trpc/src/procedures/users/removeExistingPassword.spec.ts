import { prisma } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import { generatePasswordResetToken } from "@recipesage/util/server/general";
import {
  anonymousTrpc,
  assignPassword,
  countAppAccess,
  createAppAccess,
  createSession,
  test,
} from "../../testutils";

describe("removeExistingPassword", () => {
  describe("success", () => {
    test("removes the password and all earlier access", async ({ user }) => {
      const password = await assignPassword(user.id);
      await createSession(user.id);
      await createAppAccess(user.id);
      const token = await generatePasswordResetToken(user);

      const response = await anonymousTrpc.users.removeExistingPassword({
        token,
      });

      expect(response.userId).toEqual(user.id);
      const sessions = await prisma.session.findMany({
        where: { userId: user.id },
      });
      expect(sessions.map((session) => session.token)).toEqual([
        response.token,
      ]);

      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.emailVerifiedAt).not.toBeNull();
      expect(updated.passwordHash).toBeNull();
      expect(await countAppAccess(user.id)).toEqual({
        personalAccessTokens: 0,
        oAuthRecords: 0,
      });

      await expect(
        anonymousTrpc.users.login({ email: user.email, password }),
      ).rejects.toMatchObject({ code: "CONFLICT" });
    });
  });

  describe("error", () => {
    test("rejects an unknown token", async () => {
      await expect(
        anonymousTrpc.users.removeExistingPassword({
          token: faker.string.alphanumeric(96),
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    test("rejects a token that was already used", async ({ user }) => {
      const token = await generatePasswordResetToken(user);
      await anonymousTrpc.users.removeExistingPassword({ token });

      await expect(
        anonymousTrpc.users.removeExistingPassword({ token }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });
  });
});
