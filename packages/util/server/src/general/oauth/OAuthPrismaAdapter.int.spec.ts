import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createHash } from "node:crypto";
import { prisma, User } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import { OAuthPrismaAdapter } from "./OAuthPrismaAdapter";
import { userFactory } from "../factories";

describe("OAuthPrismaAdapter", () => {
  let user: User;
  const createdIds: string[] = [];

  const toStoredId = (id: string) =>
    createHash("sha256").update(id).digest("hex");

  const newId = () => {
    const id = faker.string.alphanumeric(32);
    createdIds.push(id, toStoredId(id));
    return id;
  };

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

  it("stores and finds a payload with indexed columns", async () => {
    const adapter = new OAuthPrismaAdapter("AccessToken");
    const id = newId();
    const grantId = faker.string.alphanumeric(16);

    await adapter.upsert(
      id,
      {
        accountId: user.id,
        clientId: "client-1",
        grantId,
        scope: "recipes:read",
      },
      60,
    );

    expect(await adapter.find(id)).toEqual({
      accountId: user.id,
      clientId: "client-1",
      grantId,
      scope: "recipes:read",
      jti: id,
    });

    const record = await prisma.oAuthRecord.findUniqueOrThrow({
      where: { model_id: { model: "AccessToken", id: toStoredId(id) } },
    });
    expect(record.userId).toEqual(user.id);
    expect(record.grantId).toEqual(grantId);
    expect(record.clientId).toEqual("client-1");
    expect(record.expiresAt).not.toBeNull();
  });

  it("stores token records under a hash and without the token value", async () => {
    const adapter = new OAuthPrismaAdapter("RefreshToken");
    const id = newId();

    await adapter.upsert(id, { jti: id, scope: "recipes:read" }, 60);

    const records = await prisma.oAuthRecord.findMany({
      where: { model: "RefreshToken", id: { in: [id, toStoredId(id)] } },
    });
    expect(records.map((record) => record.id)).toEqual([toStoredId(id)]);
    expect(records[0].payload).not.toContain(id);
    expect((await adapter.find(id))?.jti).toEqual(id);
  });

  it("stores other records under their own id", async () => {
    const adapter = new OAuthPrismaAdapter("Grant");
    const id = newId();

    await adapter.upsert(id, { jti: id, accountId: user.id }, 60);

    const record = await prisma.oAuthRecord.findUniqueOrThrow({
      where: { model_id: { model: "Grant", id } },
    });
    expect(record.payload).toContain(id);
  });

  it("gives a connection the expiry from its expiresAt column", async () => {
    const adapter = new OAuthPrismaAdapter("Grant");
    const id = newId();
    await adapter.upsert(id, { accountId: user.id, exp: 1 }, 60);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await prisma.oAuthRecord.update({
      where: { model_id: { model: "Grant", id } },
      data: { expiresAt },
    });

    expect((await adapter.find(id))?.exp).toEqual(
      Math.floor(expiresAt.getTime() / 1000),
    );
  });

  it("keeps the same id separate between models", async () => {
    const accessTokens = new OAuthPrismaAdapter("AccessToken");
    const refreshTokens = new OAuthPrismaAdapter("RefreshToken");
    const id = newId();

    await accessTokens.upsert(id, { scope: "a" }, 60);
    await refreshTokens.upsert(id, { scope: "b" }, 60);

    expect((await accessTokens.find(id))?.scope).toEqual("a");
    expect((await refreshTokens.find(id))?.scope).toEqual("b");
  });

  it("does not return expired records", async () => {
    const adapter = new OAuthPrismaAdapter("AccessToken");
    const id = newId();
    await adapter.upsert(id, { scope: "recipes:read" }, 60);
    await prisma.oAuthRecord.update({
      where: { model_id: { model: "AccessToken", id: toStoredId(id) } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    expect(await adapter.find(id)).toBeUndefined();
  });

  it("marks records as consumed only once", async () => {
    const adapter = new OAuthPrismaAdapter("AuthorizationCode");
    const id = newId();
    await adapter.upsert(id, { scope: "recipes:read" }, 60);

    await adapter.consume(id);
    expect((await adapter.find(id))?.consumed).toEqual(expect.any(Number));

    await expect(adapter.consume(id)).rejects.toThrow();
  });

  it("finds sessions by uid", async () => {
    const adapter = new OAuthPrismaAdapter("Session");
    const id = newId();
    const uid = faker.string.alphanumeric(16);
    await adapter.upsert(id, { uid, accountId: user.id }, 60);

    expect((await adapter.findByUid(uid))?.accountId).toEqual(user.id);
    expect(await adapter.findByUid("missing")).toBeUndefined();
  });

  it("destroys a record", async () => {
    const adapter = new OAuthPrismaAdapter("AccessToken");
    const id = newId();
    await adapter.upsert(id, { scope: "recipes:read" }, 60);

    await adapter.destroy(id);

    expect(await adapter.find(id)).toBeUndefined();
  });

  it("revokes only the records of its own model for a grant", async () => {
    const accessTokens = new OAuthPrismaAdapter("AccessToken");
    const refreshTokens = new OAuthPrismaAdapter("RefreshToken");
    const grantId = faker.string.alphanumeric(16);
    const accessTokenId = newId();
    const refreshTokenId = newId();
    await accessTokens.upsert(accessTokenId, { grantId }, 60);
    await refreshTokens.upsert(refreshTokenId, { grantId }, 60);

    await accessTokens.revokeByGrantId(grantId);

    expect(await accessTokens.find(accessTokenId)).toBeUndefined();
    expect(await refreshTokens.find(refreshTokenId)).toBeDefined();
  });

  it("rejects a repeated replay detection entry until it expires", async () => {
    const adapter = new OAuthPrismaAdapter("ReplayDetection");
    const id = newId();

    await adapter.upsert(id, { iss: "client" }, 60);
    await expect(adapter.upsert(id, { iss: "client" }, 60)).rejects.toThrow(
      "Replay detected",
    );

    await prisma.oAuthRecord.update({
      where: { model_id: { model: "ReplayDetection", id } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await expect(
      adapter.upsert(id, { iss: "client" }, 60),
    ).resolves.toBeUndefined();
  });

  it("removes records when the user is deleted", async () => {
    const adapter = new OAuthPrismaAdapter("Grant");
    const id = newId();
    await adapter.upsert(id, { accountId: user.id, clientId: "client" }, 60);

    await prisma.user.delete({ where: { id: user.id } });

    expect(await adapter.find(id)).toBeUndefined();
  });
});
