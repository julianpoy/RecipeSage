import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { prisma, PrintTokenResourceType, User } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import { generatePrintToken } from "./generatePrintToken";
import { userFactory } from "../factories";

describe("generatePrintToken", () => {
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

  const getRecipePrintableResource = () => ({
    resourceType: PrintTokenResourceType.RECIPE,
    resourceId: faker.string.uuid(),
  });

  it("creates a token that expires 2 hours after it is created", async () => {
    const before = Date.now();
    const { expiresAt } = await generatePrintToken(
      user.id,
      getRecipePrintableResource(),
    );
    const after = Date.now();

    const twoHoursMs = 2 * 60 * 60 * 1000;
    expect(expiresAt.getTime()).toBeGreaterThanOrEqual(before + twoHoursMs);
    expect(expiresAt.getTime()).toBeLessThanOrEqual(after + twoHoursMs);

    const printToken = await prisma.printToken.findFirstOrThrow({
      where: { userId: user.id },
    });
    expect(printToken.expiresAt).toEqual(expiresAt);
  });

  it("stores the resource the token is for", async () => {
    const printableResource = getRecipePrintableResource();
    await generatePrintToken(user.id, printableResource);

    const printToken = await prisma.printToken.findFirstOrThrow({
      where: { userId: user.id },
    });
    expect(printToken.resourceType).toBe(printableResource.resourceType);
    expect(printToken.resourceId).toBe(printableResource.resourceId);
  });

  it("creates a different token each time", async () => {
    const printableResource = getRecipePrintableResource();
    const first = await generatePrintToken(user.id, printableResource);
    const second = await generatePrintToken(user.id, printableResource);

    expect(first.token).not.toBe(second.token);
  });
});
