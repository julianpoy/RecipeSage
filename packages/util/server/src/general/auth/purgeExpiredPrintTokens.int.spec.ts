import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { prisma, PrintTokenResourceType, User } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import { purgeExpiredPrintTokens } from "./purgeExpiredPrintTokens";
import { userFactory } from "../factories";

describe("purgeExpiredPrintTokens", () => {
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

  const createPrintToken = (expiresAt: Date) =>
    prisma.printToken.create({
      data: {
        userId: user.id,
        tokenHash: faker.string.alphanumeric(64),
        resourceType: PrintTokenResourceType.RECIPE,
        resourceId: faker.string.uuid(),
        expiresAt,
      },
    });

  it("deletes expired print tokens and keeps the others", async () => {
    const expired = await createPrintToken(new Date(Date.now() - 1000));
    const active = await createPrintToken(new Date(Date.now() + 60 * 1000));

    await purgeExpiredPrintTokens();

    const remainingIds = (
      await prisma.printToken.findMany({
        where: { userId: user.id },
        select: { id: true },
      })
    ).map((printToken) => printToken.id);

    expect(remainingIds).not.toContain(expired.id);
    expect(remainingIds).toContain(active.id);
  });
});
