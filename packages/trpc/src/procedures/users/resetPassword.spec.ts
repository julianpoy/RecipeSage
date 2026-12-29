import { prisma } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import {
  generatePasswordResetToken,
  hashPasswordResetToken,
  validatePasswordHash,
} from "@recipesage/util/server/general";
import {
  anonymousTrpc,
  countAppAccess,
  createAppAccess,
  createSession,
  test,
} from "../../testutils";

const { sendPasswordChangedEmailMock } = vi.hoisted(() => ({
  sendPasswordChangedEmailMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@recipesage/util/server/general", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@recipesage/util/server/general")>();
  return {
    ...actual,
    sendPasswordChangedEmail: sendPasswordChangedEmailMock,
  };
});

describe("resetPassword", () => {
  beforeEach(() => {
    sendPasswordChangedEmailMock.mockClear();
    sendPasswordChangedEmailMock.mockResolvedValue(undefined);
  });

  describe("success", () => {
    test("sets the new password and returns a new session", async ({
      user,
    }) => {
      const token = await generatePasswordResetToken(user);
      const password = faker.internet.password({ length: 12 });

      const response = await anonymousTrpc.users.resetPassword({
        token,
        password,
      });

      expect(response.userId).toEqual(user.id);
      expect(response.email).toEqual(user.email);
      expect(response.isNewUser).toEqual(false);

      const sessions = await prisma.session.findMany({
        where: { userId: user.id },
      });
      expect(sessions.map((session) => session.token)).toEqual([
        response.token,
      ]);

      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.lastLogin).not.toBeNull();
      if (
        !updated.passwordHash ||
        !updated.passwordSalt ||
        !updated.passwordVersion
      ) {
        throw new Error("password credentials missing after resetPassword");
      }
      expect(
        await validatePasswordHash(password, {
          passwordHash: updated.passwordHash,
          passwordSalt: updated.passwordSalt,
          passwordVersion: updated.passwordVersion,
        }),
      ).toEqual(true);
    });

    test("removes existing sessions, FCM tokens, and all reset tokens", async ({
      user,
    }) => {
      const oldSession = await createSession(user.id);
      await prisma.fCMToken.create({
        data: {
          userId: user.id,
          token: faker.string.alphanumeric(40),
        },
      });
      const token = await generatePasswordResetToken(user);
      await generatePasswordResetToken(user);

      await anonymousTrpc.users.resetPassword({
        token,
        password: faker.internet.password({ length: 12 }),
      });

      expect(
        await prisma.session.findUnique({ where: { id: oldSession.id } }),
      ).toBeNull();
      expect(
        await prisma.fCMToken.count({ where: { userId: user.id } }),
      ).toEqual(0);
      expect(
        await prisma.passwordResetToken.count({ where: { userId: user.id } }),
      ).toEqual(0);
    });

    test("marks the email as verified", async ({ user }) => {
      const token = await generatePasswordResetToken(user);

      await anonymousTrpc.users.resetPassword({
        token,
        password: faker.internet.password({ length: 12 }),
      });

      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.emailVerifiedAt).not.toBeNull();
    });

    test("removes access tokens and connected apps only when asked to", async ({
      user,
    }) => {
      await createAppAccess(user.id);

      await anonymousTrpc.users.resetPassword({
        token: await generatePasswordResetToken(user),
        password: faker.internet.password({ length: 12 }),
      });
      expect(await countAppAccess(user.id)).toEqual({
        personalAccessTokens: 1,
        oAuthRecords: 1,
      });

      await anonymousTrpc.users.resetPassword({
        token: await generatePasswordResetToken(user),
        password: faker.internet.password({ length: 12 }),
        disconnectApps: true,
      });
      expect(await countAppAccess(user.id)).toEqual({
        personalAccessTokens: 0,
        oAuthRecords: 0,
      });
    });

    test("sends the password changed email", async ({ user }) => {
      const token = await generatePasswordResetToken(user);

      await anonymousTrpc.users.resetPassword({
        token,
        password: faker.internet.password({ length: 12 }),
      });

      expect(sendPasswordChangedEmailMock).toHaveBeenCalledTimes(1);
      expect(sendPasswordChangedEmailMock.mock.calls[0][0].toAddresses).toEqual(
        [user.email],
      );
    });

    test("succeeds when the password changed email fails", async ({ user }) => {
      sendPasswordChangedEmailMock.mockRejectedValueOnce(new Error("failed"));
      const token = await generatePasswordResetToken(user);

      const response = await anonymousTrpc.users.resetPassword({
        token,
        password: faker.internet.password({ length: 12 }),
      });

      expect(response.userId).toEqual(user.id);
    });
  });

  describe("error", () => {
    test("rejects an unknown token", async () => {
      await expect(
        anonymousTrpc.users.resetPassword({
          token: faker.string.alphanumeric(96),
          password: faker.internet.password({ length: 12 }),
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(sendPasswordChangedEmailMock).not.toHaveBeenCalled();
    });

    test("rejects an expired token and keeps the password", async ({
      user,
    }) => {
      const token = faker.string.alphanumeric(96);
      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          email: user.email,
          tokenHash: hashPasswordResetToken(token),
          expires: new Date(Date.now() - 1000),
        },
      });

      await expect(
        anonymousTrpc.users.resetPassword({
          token,
          password: faker.internet.password({ length: 12 }),
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });

      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.passwordHash).toEqual(user.passwordHash);
    });

    test("rejects a token that was sent to an earlier email of the account", async ({
      user,
    }) => {
      const token = await generatePasswordResetToken(user);
      await prisma.user.update({
        where: { id: user.id },
        data: { email: faker.internet.email().toLowerCase() },
      });

      await expect(
        anonymousTrpc.users.resetPassword({
          token,
          password: faker.internet.password({ length: 12 }),
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });

      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.emailVerifiedAt).toBeNull();
      expect(updated.passwordHash).toEqual(user.passwordHash);
    });

    test("rejects a token that was already used", async ({ user }) => {
      const token = await generatePasswordResetToken(user);

      await anonymousTrpc.users.resetPassword({
        token,
        password: faker.internet.password({ length: 12 }),
      });

      await expect(
        anonymousTrpc.users.resetPassword({
          token,
          password: faker.internet.password({ length: 12 }),
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    });

    test("allows only one of two concurrent requests with one token", async ({
      user,
    }) => {
      const token = await generatePasswordResetToken(user);

      const results = await Promise.allSettled([
        anonymousTrpc.users.resetPassword({
          token,
          password: faker.internet.password({ length: 12 }),
        }),
        anonymousTrpc.users.resetPassword({
          token,
          password: faker.internet.password({ length: 12 }),
        }),
      ]);

      expect(
        results.filter((result) => result.status === "fulfilled").length,
      ).toEqual(1);
    });

    test("rejects a short password and keeps the token", async ({ user }) => {
      const token = await generatePasswordResetToken(user);

      await expect(
        anonymousTrpc.users.resetPassword({ token, password: "12345" }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });

      expect(
        await prisma.passwordResetToken.count({ where: { userId: user.id } }),
      ).toEqual(1);
    });
  });
});
