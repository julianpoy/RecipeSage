import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { prisma, User } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import { purgeStaleOAuthRecordsAndPersonalAccessTokens } from "./purgeStaleOAuthRecordsAndPersonalAccessTokens";
import { userFactory } from "../factories";

const daysAgo = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date;
};

describe("purgeStaleOAuthRecordsAndPersonalAccessTokens", () => {
  let user: User;
  const createdIds: string[] = [];

  const createRecord = async (
    model: string,
    data: {
      clientId?: string;
      createdAt?: Date;
      expiresAt?: Date;
      consumedAt?: Date;
    } = {},
  ) => {
    const id = faker.string.alphanumeric(32);
    createdIds.push(id);
    await prisma.oAuthRecord.create({
      data: {
        id,
        model,
        payload: "{}",
        userId: user.id,
        ...data,
      },
    });
    return id;
  };

  const recordExists = async (model: string, id: string) =>
    !!(await prisma.oAuthRecord.findUnique({
      where: { model_id: { model, id } },
    }));

  beforeEach(async () => {
    user = await prisma.user.create({ data: userFactory() });
  });

  afterEach(async () => {
    await prisma.oAuthRecord.deleteMany({
      where: { id: { in: createdIds } },
    });
    createdIds.length = 0;
    await prisma.user.deleteMany({ where: { id: user.id } });
  });

  it("deletes expired records and keeps current ones", async () => {
    const expiredId = await createRecord("AccessToken", {
      expiresAt: daysAgo(1),
    });
    const currentId = await createRecord("AccessToken", {
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    });

    await purgeStaleOAuthRecordsAndPersonalAccessTokens();

    expect(await recordExists("AccessToken", expiredId)).toBe(false);
    expect(await recordExists("AccessToken", currentId)).toBe(true);
  });

  it("deletes refresh tokens that were used over a day ago", async () => {
    const inTwoMonths = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
    const usedLongAgoId = await createRecord("RefreshToken", {
      expiresAt: inTwoMonths,
      consumedAt: daysAgo(2),
    });
    const usedRecentlyId = await createRecord("RefreshToken", {
      expiresAt: inTwoMonths,
      consumedAt: new Date(),
    });
    const unusedId = await createRecord("RefreshToken", {
      expiresAt: inTwoMonths,
    });

    await purgeStaleOAuthRecordsAndPersonalAccessTokens();

    expect(await recordExists("RefreshToken", usedLongAgoId)).toBe(false);
    expect(await recordExists("RefreshToken", usedRecentlyId)).toBe(true);
    expect(await recordExists("RefreshToken", unusedId)).toBe(true);
  });

  it("deletes only old clients that have no grant", async () => {
    const oldUnusedClientId = await createRecord("Client", {
      createdAt: daysAgo(31),
    });
    const oldGrantedClientId = await createRecord("Client", {
      createdAt: daysAgo(31),
    });
    await createRecord("Grant", {
      clientId: oldGrantedClientId,
    });
    const newUnusedClientId = await createRecord("Client");

    await purgeStaleOAuthRecordsAndPersonalAccessTokens();

    expect(await recordExists("Client", oldUnusedClientId)).toBe(false);
    expect(await recordExists("Client", oldGrantedClientId)).toBe(true);
    expect(await recordExists("Client", newUnusedClientId)).toBe(true);
  });

  it("deletes personal access tokens that expired over 30 days ago", async () => {
    const longExpired = await prisma.personalAccessToken.create({
      data: {
        userId: user.id,
        name: "Old",
        tokenHash: faker.string.alphanumeric(64),
        scopes: ["recipes:read"],
        expiresAt: daysAgo(31),
      },
    });
    const recentlyExpired = await prisma.personalAccessToken.create({
      data: {
        userId: user.id,
        name: "Recent",
        tokenHash: faker.string.alphanumeric(64),
        scopes: ["recipes:read"],
        expiresAt: daysAgo(1),
      },
    });

    await purgeStaleOAuthRecordsAndPersonalAccessTokens();

    expect(
      await prisma.personalAccessToken.findUnique({
        where: { id: longExpired.id },
      }),
    ).toBeNull();
    expect(
      await prisma.personalAccessToken.findUnique({
        where: { id: recentlyExpired.id },
      }),
    ).not.toBeNull();
  });
});
