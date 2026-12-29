import { setTimeout } from "node:timers/promises";
import { prisma } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import {
  config,
  hashPasswordResetToken,
} from "@recipesage/util/server/general";
import { anonymousTrpc } from "../../testutils";

const { sendPasswordResetEmailMock } = vi.hoisted(() => ({
  sendPasswordResetEmailMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@recipesage/util/server/general", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@recipesage/util/server/general")>();
  return {
    ...actual,
    sendPasswordResetEmail: sendPasswordResetEmailMock,
  };
});

describe("forgotPassword", () => {
  const createdEmails: string[] = [];

  beforeEach(() => {
    sendPasswordResetEmailMock.mockClear();
    config.passwordReset.useLegacyLinks = false;
  });

  afterEach(async () => {
    if (createdEmails.length === 0) return;
    await prisma.user.deleteMany({
      where: {
        email: {
          in: createdEmails.splice(0, createdEmails.length),
        },
      },
    });
  });

  describe("success", () => {
    test("creates a reset token and sends the reset email", async () => {
      const email = faker.internet.email().toLowerCase();
      const user = await prisma.user.create({
        data: {
          name: faker.person.fullName(),
          email,
        },
      });
      createdEmails.push(email);

      const response = await anonymousTrpc.users.forgotPassword({ email });
      expect(response).toEqual("Email sent");

      const sessions = await prisma.session.findMany({
        where: { userId: user.id },
      });
      expect(sessions.length).toEqual(0);

      const resetTokens = await prisma.passwordResetToken.findMany({
        where: { userId: user.id },
      });
      expect(resetTokens.length).toEqual(1);

      const validityMs = resetTokens[0].expires.getTime() - Date.now();
      expect(validityMs).toBeGreaterThan(59 * 60 * 1000);
      expect(validityMs).toBeLessThanOrEqual(60 * 60 * 1000);

      expect(sendPasswordResetEmailMock).toHaveBeenCalledTimes(1);
      const call = sendPasswordResetEmailMock.mock.calls[0][0];
      expect(call.toAddresses).toEqual([email]);

      const resetLink = new URL(call.resetLink);
      expect(resetLink.pathname).toEqual("/app/reset-password");

      const token = resetLink.searchParams.get("token");
      expect(token).toBeTruthy();
      expect(token).not.toEqual(resetTokens[0].tokenHash);
      expect(hashPasswordResetToken(token ?? "")).toEqual(
        resetTokens[0].tokenHash,
      );
    });

    test("keeps earlier unexpired tokens and removes expired tokens", async () => {
      const email = faker.internet.email().toLowerCase();
      const user = await prisma.user.create({
        data: {
          name: faker.person.fullName(),
          email,
        },
      });
      createdEmails.push(email);

      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: faker.string.alphanumeric(64),
          expires: new Date(Date.now() - 1000),
        },
      });

      await anonymousTrpc.users.forgotPassword({ email });
      await anonymousTrpc.users.forgotPassword({ email });

      const resetTokens = await prisma.passwordResetToken.findMany({
        where: { userId: user.id },
      });
      expect(resetTokens.length).toEqual(2);
      for (const resetToken of resetTokens) {
        expect(resetToken.expires.getTime()).toBeGreaterThan(Date.now());
      }
    });

    test("matches the email case-insensitively", async () => {
      const email = faker.internet.email().toLowerCase();
      const user = await prisma.user.create({
        data: {
          name: faker.person.fullName(),
          email,
        },
      });
      createdEmails.push(email);

      await anonymousTrpc.users.forgotPassword({ email: email.toUpperCase() });

      const resetTokens = await prisma.passwordResetToken.findMany({
        where: { userId: user.id },
      });
      expect(resetTokens.length).toEqual(1);
    });
  });

  describe("legacy links", () => {
    test("sends a session link to the account page and creates no reset token", async () => {
      config.passwordReset.useLegacyLinks = true;

      const email = faker.internet.email().toLowerCase();
      const user = await prisma.user.create({
        data: {
          name: faker.person.fullName(),
          email,
        },
      });
      createdEmails.push(email);

      const response = await anonymousTrpc.users.forgotPassword({ email });
      expect(response).toEqual("Email sent");

      const resetTokens = await prisma.passwordResetToken.findMany({
        where: { userId: user.id },
      });
      expect(resetTokens.length).toEqual(0);

      const sessions = await prisma.session.findMany({
        where: { userId: user.id },
      });
      expect(sessions.length).toEqual(1);

      expect(sendPasswordResetEmailMock).toHaveBeenCalledTimes(1);
      const resetLink = new URL(
        sendPasswordResetEmailMock.mock.calls[0][0].resetLink,
      );
      expect(resetLink.pathname).toEqual("/app/settings/account");
      expect(resetLink.searchParams.get("token")).toEqual(sessions[0].token);
    });
  });

  describe("error", () => {
    test("creates no reset token when the email changes at the same time", async () => {
      const email = faker.internet.email().toLowerCase();
      const newEmail = faker.internet.email().toLowerCase();
      const user = await prisma.user.create({
        data: {
          name: faker.person.fullName(),
          email,
        },
      });
      createdEmails.push(email, newEmail);

      const { pendingResults } = await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: user.id },
          data: { email: newEmail },
        });
        const pendingResults = Promise.allSettled([
          anonymousTrpc.users.forgotPassword({ email }),
        ]);
        await setTimeout(300);
        return { pendingResults };
      });

      const [result] = await pendingResults;
      expect(result).toMatchObject({
        status: "rejected",
        reason: { code: "NOT_FOUND" },
      });
      expect(
        await prisma.passwordResetToken.count({ where: { userId: user.id } }),
      ).toEqual(0);
      expect(sendPasswordResetEmailMock).not.toHaveBeenCalled();
    });

    test("throws when no user matches the email", async () => {
      const email = faker.internet.email().toLowerCase();

      await expect(
        anonymousTrpc.users.forgotPassword({ email }),
      ).rejects.toThrow("An account with that email address was not found");
      expect(sendPasswordResetEmailMock).not.toHaveBeenCalled();
    });
  });
});
