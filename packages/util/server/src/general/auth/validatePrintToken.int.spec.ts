import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { prisma, PrintTokenResourceType, User } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import { validatePrintToken } from "./validatePrintToken";
import { generatePrintToken } from "./generatePrintToken";
import { hashPrintToken } from "./hashPrintToken";
import { userFactory } from "../factories";

describe("validatePrintToken", () => {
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

  it("returns the user for a token used on the resource it was created for", async () => {
    const printableResource = getRecipePrintableResource();
    const { token } = await generatePrintToken(user.id, printableResource);

    const result = await validatePrintToken(token, printableResource);

    expect(result).toEqual({ userId: user.id });
  });

  it("stores only a hash of the token", async () => {
    const printableResource = getRecipePrintableResource();
    const { token } = await generatePrintToken(user.id, printableResource);

    const stored = await prisma.printToken.findMany({
      where: { userId: user.id },
    });

    expect(stored.length).toEqual(1);
    expect(stored[0].tokenHash).toEqual(hashPrintToken(token));
    expect(stored[0].tokenHash).not.toEqual(token);
  });

  it("returns undefined for a different resource id", async () => {
    const printableResource = getRecipePrintableResource();
    const { token } = await generatePrintToken(user.id, printableResource);

    const result = await validatePrintToken(token, {
      ...printableResource,
      resourceId: faker.string.uuid(),
    });

    expect(result).toBeUndefined();
  });

  it("returns undefined for a different resource type", async () => {
    const printableResource = getRecipePrintableResource();
    const { token } = await generatePrintToken(user.id, printableResource);

    const result = await validatePrintToken(token, {
      ...printableResource,
      resourceType: PrintTokenResourceType.MEAL_PLAN,
    });

    expect(result).toBeUndefined();
  });

  it("returns undefined for an expired token", async () => {
    const printableResource = getRecipePrintableResource();
    const { token } = await generatePrintToken(user.id, printableResource);
    await prisma.printToken.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const result = await validatePrintToken(token, printableResource);

    expect(result).toBeUndefined();
  });

  it("returns undefined for an unknown token", async () => {
    const result = await validatePrintToken(
      faker.string.alphanumeric(43),
      getRecipePrintableResource(),
    );

    expect(result).toBeUndefined();
  });
});
