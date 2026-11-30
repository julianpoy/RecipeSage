import { prisma } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import { test, anonymousTrpc } from "../../testutils";

const createGrant = async (
  userId: string,
  scopes: string[],
  expiresAt: Date | null = null,
) => {
  const id = faker.string.alphanumeric(32);
  await prisma.oAuthRecord.create({
    data: {
      model: "Grant",
      id,
      userId,
      clientId: "client-1",
      clientName: "Test Agent",
      payload: JSON.stringify({
        accountId: userId,
        clientId: "client-1",
      }),
      scopes,
      expiresAt,
    },
  });
  return id;
};

describe("getOAuthConnections", () => {
  describe("success", () => {
    test("lists the caller's grants with their scopes", async ({
      trpc,
      user,
    }) => {
      const grantId = await createGrant(user.id, [
        "recipes:write",
        "recipes:read",
        "unknown:scope",
      ]);

      const connections = await trpc.oauth.getOAuthConnections();

      expect(connections).toEqual([
        {
          id: grantId,
          clientId: "client-1",
          clientName: "Test Agent",
          scopes: ["recipes:read", "recipes:write"],
          createdAt: expect.any(Date),
          lastUsedAt: null,
        },
      ]);
    });

    test("reports when a grant was last used", async ({ trpc, user }) => {
      const grantId = await createGrant(user.id, ["recipes:read"]);
      const lastUsedAt = new Date();
      await prisma.oAuthRecord.update({
        where: { model_id: { model: "Grant", id: grantId } },
        data: { lastUsedAt },
      });

      const [connection] = await trpc.oauth.getOAuthConnections();

      expect(connection.lastUsedAt).toEqual(lastUsedAt);
    });

    test("does not list other users' grants or expired grants", async ({
      trpc,
      user,
      user2,
    }) => {
      await createGrant(user2.id, ["recipes:read"]);
      await createGrant(user.id, ["recipes:read"], new Date(Date.now() - 1000));

      const connections = await trpc.oauth.getOAuthConnections();

      expect(connections).toEqual([]);
    });
  });

  describe("error", () => {
    test("throws when the caller is not logged in", async () => {
      await expect(anonymousTrpc.oauth.getOAuthConnections()).rejects.toThrow(
        "Must be logged in",
      );
    });
  });
});
