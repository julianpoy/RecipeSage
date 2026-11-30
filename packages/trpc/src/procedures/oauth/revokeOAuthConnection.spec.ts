import { prisma } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import { test } from "../../testutils";

const createGrantWithTokens = async (userId: string) => {
  const grantId = faker.string.alphanumeric(32);
  await prisma.oAuthRecord.create({
    data: {
      model: "Grant",
      id: grantId,
      userId,
      payload: JSON.stringify({ accountId: userId }),
    },
  });
  for (const model of ["AccessToken", "RefreshToken"]) {
    await prisma.oAuthRecord.create({
      data: {
        model,
        id: faker.string.alphanumeric(32),
        userId,
        grantId,
        payload: JSON.stringify({ grantId }),
      },
    });
  }
  return grantId;
};

describe("revokeOAuthConnection", () => {
  describe("success", () => {
    test("deletes the grant and all of its tokens", async ({ trpc, user }) => {
      const grantId = await createGrantWithTokens(user.id);

      await trpc.oauth.revokeOAuthConnection({ id: grantId });

      const remaining = await prisma.oAuthRecord.count({
        where: {
          OR: [{ id: grantId }, { grantId }],
        },
      });
      expect(remaining).toEqual(0);
    });
  });

  describe("error", () => {
    test("does not revoke another user's grant", async ({ trpc2, user }) => {
      const grantId = await createGrantWithTokens(user.id);

      await expect(
        trpc2.oauth.revokeOAuthConnection({ id: grantId }),
      ).rejects.toThrow("Connection not found");

      const remaining = await prisma.oAuthRecord.count({
        where: {
          OR: [{ id: grantId }, { grantId }],
        },
      });
      expect(remaining).toEqual(3);
    });
  });
});
