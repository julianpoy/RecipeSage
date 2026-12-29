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

describe("confirmExistingPassword", () => {
  describe("success", () => {
    test("marks the email as verified and keeps all access", async ({
      user,
    }) => {
      const password = await assignPassword(user.id);
      const otherSession = await createSession(user.id);
      await createAppAccess(user.id);
      const token = await generatePasswordResetToken(user);

      const response = await anonymousTrpc.users.confirmExistingPassword({
        token,
        password,
      });

      expect(response.userId).toEqual(user.id);
      const session = await prisma.session.findUnique({
        where: { token: response.token },
      });
      expect(session?.userId).toEqual(user.id);

      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.emailVerifiedAt).not.toBeNull();
      expect(updated.passwordHash).not.toBeNull();
      expect(
        await prisma.session.findUnique({ where: { id: otherSession.id } }),
      ).not.toBeNull();
      expect(await countAppAccess(user.id)).toEqual({
        personalAccessTokens: 1,
        oAuthRecords: 1,
      });
    });
  });

  describe("error", () => {
    test("rejects an incorrect password and lets the caller try again", async ({
      user,
    }) => {
      const password = await assignPassword(user.id);
      const token = await generatePasswordResetToken(user);

      await expect(
        anonymousTrpc.users.confirmExistingPassword({
          token,
          password: "incorrect",
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      const unchanged = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(unchanged.emailVerifiedAt).toBeNull();

      const response = await anonymousTrpc.users.confirmExistingPassword({
        token,
        password,
      });
      expect(response.userId).toEqual(user.id);
    });

    test("rejects an unknown token", async () => {
      await expect(
        anonymousTrpc.users.confirmExistingPassword({
          token: faker.string.alphanumeric(96),
          password: "anything",
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    test("rejects a token that was created for an earlier email of the account", async ({
      user,
    }) => {
      const password = await assignPassword(user.id);
      const token = await generatePasswordResetToken(user);
      await prisma.user.update({
        where: { id: user.id },
        data: { email: faker.internet.email().toLowerCase() },
      });

      await expect(
        anonymousTrpc.users.confirmExistingPassword({ token, password }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });

      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.emailVerifiedAt).toBeNull();
    });
  });
});
