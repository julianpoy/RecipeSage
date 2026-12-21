import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { prisma, User } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import { purgeExpiredPasswordResetTokens } from "./purgeExpiredPasswordResetTokens";
import { userFactory } from "../factories";

describe("purgeExpiredPasswordResetTokens", () => {
  let user: User;
  const cleanupIds: string[] = [];

  beforeEach(async () => {
    user = await prisma.user.create({ data: userFactory() });
    cleanupIds.push(user.id);
  });

  afterEach(async () => {
    await prisma.user.deleteMany({ where: { id: { in: cleanupIds } } });
    cleanupIds.length = 0;
  });

  const createPasswordResetToken = (expires: Date) =>
    prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: faker.string.alphanumeric(64),
        expires,
      },
    });

  it("deletes expired password reset tokens and keeps the others", async () => {
    const expired = await createPasswordResetToken(new Date(Date.now() - 1000));
    const active = await createPasswordResetToken(
      new Date(Date.now() + 60 * 1000),
    );

    await purgeExpiredPasswordResetTokens();

    const remainingIds = (
      await prisma.passwordResetToken.findMany({
        where: { userId: user.id },
        select: { id: true },
      })
    ).map((passwordResetToken) => passwordResetToken.id);

    expect(remainingIds).not.toContain(expired.id);
    expect(remainingIds).toContain(active.id);
  });
});
