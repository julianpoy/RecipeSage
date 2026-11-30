import { prisma } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import { test, anonymousTrpc } from "../../testutils";

const REDIRECT_URI = "http://127.0.0.1:9999/callback";

const createClientAndInteraction = async (scope?: string) => {
  const clientId = faker.string.alphanumeric(32);
  const uid = faker.string.alphanumeric(32);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  await prisma.oAuthRecord.create({
    data: {
      model: "Client",
      id: clientId,
      clientId,
      payload: JSON.stringify({
        client_id: clientId,
        client_name: "Test Agent",
        redirect_uris: [REDIRECT_URI],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
        application_type: "native",
      }),
    },
  });

  await prisma.oAuthRecord.create({
    data: {
      model: "Interaction",
      id: uid,
      payload: JSON.stringify({
        jti: uid,
        kind: "Interaction",
        exp: Math.floor(expiresAt.getTime() / 1000),
        iat: Math.floor(Date.now() / 1000),
        returnTo: `https://example.com/oauth/auth/${uid}`,
        prompt: { name: "login", reasons: [], details: {} },
        params: {
          client_id: clientId,
          redirect_uri: REDIRECT_URI,
          response_type: "code",
          ...(scope ? { scope } : {}),
        },
        session: {},
      }),
      expiresAt,
    },
  });

  return { clientId, uid };
};

describe("getOAuthInteraction", () => {
  describe("success", () => {
    test("returns the client and the requested scopes", async ({ trpc }) => {
      const { clientId, uid } = await createClientAndInteraction(
        "recipes:read mealPlans:write openid",
      );

      const interaction = await trpc.oauth.getOAuthInteraction({ uid });

      expect(interaction).toEqual({
        clientId,
        clientName: "Test Agent",
        clientUri: null,
        clientHost: null,
        redirectTarget: "127.0.0.1:9999",
        scopes: ["recipes:read", "mealPlans:write"],
      });
    });

    test("returns every scope when the client asks for none", async ({
      trpc,
    }) => {
      const { uid } = await createClientAndInteraction();

      const interaction = await trpc.oauth.getOAuthInteraction({ uid });

      expect(interaction.scopes).toEqual([
        "recipes:read",
        "recipes:write",
        "mealPlans:read",
        "mealPlans:write",
        "shoppingLists:read",
        "shoppingLists:write",
        "sharing",
      ]);
    });
  });

  describe("error", () => {
    test("throws when the authorization request does not exist", async ({
      trpc,
    }) => {
      await expect(
        trpc.oauth.getOAuthInteraction({ uid: "missing-interaction" }),
      ).rejects.toThrow("Authorization request not found or expired");
    });

    test("throws when the caller is not logged in", async () => {
      await expect(
        anonymousTrpc.oauth.getOAuthInteraction({ uid: "missing-interaction" }),
      ).rejects.toThrow("Must be logged in");
    });
  });
});
