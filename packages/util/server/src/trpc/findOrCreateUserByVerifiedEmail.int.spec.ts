import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { setTimeout } from "node:timers/promises";
import { prisma } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import { config } from "../general";
import { findOrCreateUserByVerifiedEmail } from "./findOrCreateUserByVerifiedEmail";

const passwordFields = {
  passwordHash: "hash",
  passwordSalt: "salt",
  passwordVersion: 2,
};

describe("findOrCreateUserByVerifiedEmail", () => {
  let email: string;

  beforeEach(() => {
    config.passwordReset.useLegacyLinks = false;
    email = faker.internet.email().toLowerCase();
  });

  afterEach(async () => {
    config.passwordReset.useLegacyLinks = false;
    await prisma.user.deleteMany({ where: { email } });
  });

  const findOrCreate = (allowRegistration = true) =>
    findOrCreateUserByVerifiedEmail({
      verifiedEmail: email,
      name: "New User",
      allowRegistration,
    });

  it("creates a user with a verified email", async () => {
    const { user, isNewUser } = await findOrCreate();

    expect(isNewUser).toEqual(true);
    expect(user.name).toEqual("New User");
    expect(user.email).toEqual(email);
    expect(user.emailVerifiedAt).not.toBeNull();
  });

  it("matches an existing user case-insensitively", async () => {
    const created = await prisma.user.create({ data: { name: "Old", email } });

    const { user, isNewUser } = await findOrCreateUserByVerifiedEmail({
      verifiedEmail: email.toUpperCase(),
      name: "New User",
      allowRegistration: true,
    });

    expect(isNewUser).toEqual(false);
    expect(user.id).toEqual(created.id);
    expect(user.name).toEqual("Old");
  });

  it("throws NOT_FOUND and creates no user when registration is not allowed", async () => {
    await expect(findOrCreate(false)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });

    expect(await prisma.user.count({ where: { email } })).toEqual(0);
  });

  it("verifies the email of an existing user without a password", async () => {
    await prisma.user.create({ data: { name: "Old", email } });

    const { user } = await findOrCreate(false);

    expect(user.emailVerifiedAt).not.toBeNull();
    expect(user.lastLogin).not.toBeNull();
  });

  it("keeps the date of an email that is already verified", async () => {
    const emailVerifiedAt = new Date("2020-01-01T00:00:00Z");
    await prisma.user.create({
      data: { name: "Old", email, emailVerifiedAt, ...passwordFields },
    });

    const { user } = await findOrCreate();

    expect(user.emailVerifiedAt).toEqual(emailVerifiedAt);
    expect(user.passwordHash).toEqual(passwordFields.passwordHash);
  });

  it("throws CONFLICT for a user with a password and an unverified email", async () => {
    await prisma.user.create({
      data: { name: "Old", email, ...passwordFields },
    });

    await expect(findOrCreate()).rejects.toMatchObject({ code: "CONFLICT" });

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.emailVerifiedAt).toBeNull();
    expect(user.lastLogin).toBeNull();
  });

  it("does not block or verify an unverified email while legacy reset links are enabled", async () => {
    config.passwordReset.useLegacyLinks = true;
    await prisma.user.create({
      data: { name: "Old", email, ...passwordFields },
    });

    const { user, isNewUser } = await findOrCreate();

    expect(isNewUser).toEqual(false);
    expect(user.emailVerifiedAt).toBeNull();
  });

  it("throws CONFLICT when a user with a password registers at the same time", async () => {
    const { pendingResults } = await prisma.$transaction(async (tx) => {
      await tx.user.create({
        data: { name: "Attacker", email, ...passwordFields },
      });
      const pendingResults = Promise.allSettled([findOrCreate()]);
      await setTimeout(300);
      return { pendingResults };
    });

    const [result] = await pendingResults;
    expect(result).toMatchObject({
      status: "rejected",
      reason: { code: "CONFLICT" },
    });
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.emailVerifiedAt).toBeNull();
  });

  it("creates one user when two sign-ins run at the same time", async () => {
    const results = await Promise.all([findOrCreate(), findOrCreate()]);

    expect(results[0].user.id).toEqual(results[1].user.id);
    expect(results.filter((result) => result.isNewUser).length).toEqual(1);
  });
});
