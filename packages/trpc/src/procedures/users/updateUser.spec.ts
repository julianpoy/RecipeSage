import { prisma } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import {
  config,
  generatePasswordResetToken,
  validatePasswordHash,
} from "@recipesage/util/server/general";
import {
  test,
  anonymousTrpc,
  assignPassword,
  countAppAccess,
  createAppAccess,
  createLegacyRecipe,
  getRecipeIdsWithChangedSyncUpdatedAt,
  expectLegacyUpdatedAt,
} from "../../testutils";

const removePassword = (userId: string) =>
  prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash: null,
      passwordSalt: null,
      passwordVersion: null,
    },
  });

describe("updateUser", () => {
  beforeEach(() => {
    config.passwordReset.useLegacyLinks = false;
  });

  afterEach(() => {
    config.passwordReset.useLegacyLinks = false;
  });

  describe("success", () => {
    test("updates the caller's name", async ({ trpc, user }) => {
      const newName = faker.person.fullName();

      const response = await trpc.users.updateUser({ name: newName });
      expect(response).toEqual("Updated");

      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.name).toEqual(newName);
    });

    test("updates the caller's email, normalizing to lowercase", async ({
      trpc,
      user,
    }) => {
      const currentPassword = await assignPassword(user.id);
      const newEmail = `${faker.string.alphanumeric(12)}@Example.com`;

      await trpc.users.updateUser({ email: newEmail, currentPassword });

      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.email).toEqual(newEmail.toLowerCase());
    });

    test("clears email verification and reset tokens only when the email changes", async ({
      trpc,
      user,
    }) => {
      const currentPassword = await assignPassword(user.id);
      await prisma.user.update({
        where: { id: user.id },
        data: { emailVerifiedAt: new Date() },
      });
      const token = await generatePasswordResetToken(user.id);

      await trpc.users.updateUser({ email: user.email, currentPassword });
      const unchanged = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(unchanged.emailVerifiedAt).not.toBeNull();
      expect(
        await prisma.passwordResetToken.count({ where: { userId: user.id } }),
      ).toEqual(1);

      await trpc.users.updateUser({
        email: faker.internet.email().toLowerCase(),
        currentPassword,
      });
      const changed = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(changed.emailVerifiedAt).toBeNull();
      await expect(
        anonymousTrpc.users.resetPassword({
          token,
          password: faker.internet.password({ length: 12 }),
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    });

    test("updates the caller's password and deletes existing sessions", async ({
      trpc,
      user,
      session,
    }) => {
      const currentPassword = await assignPassword(user.id);
      const newPassword = faker.internet.password({ length: 12 });

      await trpc.users.updateUser({ password: newPassword, currentPassword });

      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.passwordHash).not.toEqual(user.passwordHash);
      if (
        !updated.passwordHash ||
        !updated.passwordSalt ||
        !updated.passwordVersion
      ) {
        throw new Error("password credentials missing after updateUser");
      }
      expect(
        await validatePasswordHash(newPassword, {
          passwordHash: updated.passwordHash,
          passwordSalt: updated.passwordSalt,
          passwordVersion: updated.passwordVersion,
        }),
      ).toEqual(true);

      const remainingSession = await prisma.session.findUnique({
        where: { id: session.id },
      });
      expect(remainingSession).toBeNull();
    });

    test("keeps access tokens and connected apps when the password changes", async ({
      trpc,
      user,
    }) => {
      const currentPassword = await assignPassword(user.id);
      await createAppAccess(user.id);

      await trpc.users.updateUser({
        password: faker.internet.password({ length: 12 }),
        currentPassword,
      });

      expect(await countAppAccess(user.id)).toEqual({
        personalAccessTokens: 1,
        oAuthRecords: 1,
      });
    });

    test("removes access tokens and connected apps when asked to", async ({
      trpc,
      user,
    }) => {
      const currentPassword = await assignPassword(user.id);
      await createAppAccess(user.id);

      await trpc.users.updateUser({
        password: faker.internet.password({ length: 12 }),
        currentPassword,
        disconnectApps: true,
      });

      expect(await countAppAccess(user.id)).toEqual({
        personalAccessTokens: 0,
        oAuthRecords: 0,
      });
    });

    test("sets a password without a current password when the account has none", async ({
      trpc,
      user,
    }) => {
      await removePassword(user.id);

      await trpc.users.updateUser({
        password: faker.internet.password({ length: 12 }),
      });

      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.passwordHash).not.toBeNull();
    });

    test("sets a first password with an email change and keeps existing access", async ({
      trpc,
      user,
      session,
    }) => {
      await removePassword(user.id);
      await createAppAccess(user.id);
      const email = faker.internet.email().toLowerCase();
      const password = faker.internet.password({ length: 12 });

      await trpc.users.updateUser({ email, password });

      const login = await anonymousTrpc.users.login({ email, password });
      expect(login.userId).toEqual(user.id);
      expect(
        await prisma.session.findUnique({ where: { id: session.id } }),
      ).not.toBeNull();
      expect(await countAppAccess(user.id)).toEqual({
        personalAccessTokens: 1,
        oAuthRecords: 1,
      });
    });

    test("allows a missing current password while legacy reset links are enabled", async ({
      trpc,
      user,
    }) => {
      config.passwordReset.useLegacyLinks = true;

      await trpc.users.updateUser({
        password: faker.internet.password({ length: 12 }),
      });

      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.passwordHash).not.toEqual(user.passwordHash);
    });

    test("updates syncUpdatedAt of sent recipes when the sender changes their name in their account", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const sentRecipe = await createLegacyRecipe(user2.id, [], user.id);
      await createLegacyRecipe(user2.id);

      await trpc.users.updateUser({ name: "renamed" });

      expect(await getRecipeIdsWithChangedSyncUpdatedAt(trpc2)).toEqual([
        sentRecipe.id,
      ]);
      await expectLegacyUpdatedAt(sentRecipe.id);
    });
  });

  describe("error", () => {
    test("throws when the email is already in use by another account", async ({
      trpc,
      user,
      user2,
    }) => {
      const currentPassword = await assignPassword(user.id);

      await expect(
        trpc.users.updateUser({ email: user2.email, currentPassword }),
      ).rejects.toThrow(
        "That email address is already in use by another account",
      );
    });

    test("rejects an email change without a password when the account has none", async ({
      trpc,
      user,
    }) => {
      await removePassword(user.id);

      await expect(
        trpc.users.updateUser({ email: faker.internet.email() }),
      ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });

      const unchanged = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(unchanged.email).toEqual(user.email);
    });

    test("rejects a missing or incorrect current password", async ({
      trpc,
      user,
    }) => {
      await assignPassword(user.id);
      const before = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      const password = faker.internet.password({ length: 12 });
      const email = faker.internet.email().toLowerCase();

      for (const input of [
        { password },
        { password, currentPassword: "incorrect" },
        { email },
        { email, currentPassword: "incorrect" },
      ]) {
        await expect(trpc.users.updateUser(input)).rejects.toMatchObject({
          code: "FORBIDDEN",
        });
      }

      const after = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(after).toEqual(before);
    });

    test("throws when the caller is not logged in", async () => {
      await expect(
        anonymousTrpc.users.updateUser({ name: "anything" }),
      ).rejects.toThrow("Must be logged in");
    });
  });
});
