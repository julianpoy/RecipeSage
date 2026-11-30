import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createHash, randomBytes } from "node:crypto";
import express from "express";
import request from "supertest";
import { prisma, Session, User } from "@recipesage/prisma";
import {
  config,
  generateSession,
  getOAuthErrorPageUrl,
  getOAuthProvider,
  OAUTH_IDLE_CONNECTION_LIFETIME_SECONDS,
  SessionType,
  userFactory,
} from "@recipesage/util/server/general";

config.api.publicUrl = "http://oauth.test/api";

const ISSUER_ORIGIN = "http://oauth.test";
const MCP_RESOURCE = "http://oauth.test/api/mcp";
const REDIRECT_URI = "http://127.0.0.1:9999/callback";

const toPath = (location: string) => {
  const url = new URL(location);
  if (url.origin !== ISSUER_ORIGIN) {
    throw new Error(`Unexpected redirect to ${location}`);
  }
  return `${url.pathname}${url.search}`;
};

const buildApp = async () => {
  const { oauthExpressRouter } = await import("./index");
  const app = express();
  app.use("/api/oauth", oauthExpressRouter);
  return app;
};

const createPkcePair = () => {
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
};

describe("OAuth authorization flow", () => {
  let app: express.Express;
  let user: User;
  let session: Session;
  let clientId: string;
  const otherClientIds: string[] = [];

  beforeAll(async () => {
    app = await buildApp();
    user = await prisma.user.create({ data: userFactory() });
    session = await generateSession(user.id, SessionType.User);

    const registration = await request(app)
      .post("/api/oauth/reg")
      .send({
        client_name: "Test Agent",
        redirect_uris: [REDIRECT_URI],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        application_type: "native",
      });
    expect(registration.status).toEqual(201);
    clientId = registration.body.client_id;
  });

  afterAll(async () => {
    await prisma.oAuthRecord.deleteMany({
      where: { clientId: { in: [clientId, ...otherClientIds] } },
    });
    await prisma.user.deleteMany({ where: { id: user.id } });
  });

  const startAuthorization = async (
    agent: ReturnType<typeof request.agent>,
    params: Record<string, string>,
  ) => {
    const authorization = await agent.get("/api/oauth/auth").query({
      client_id: clientId,
      redirect_uri: REDIRECT_URI,
      response_type: "code",
      state: "state-value",
      resource: MCP_RESOURCE,
      ...params,
    });
    return authorization;
  };

  const openInteraction = async (
    agent: ReturnType<typeof request.agent>,
    challenge: string,
    scope?: string,
    authorizationParams: Record<string, string> = {},
  ) => {
    const authorization = await startAuthorization(agent, {
      code_challenge: challenge,
      code_challenge_method: "S256",
      ...(scope ? { scope } : {}),
      ...authorizationParams,
    });
    expect(authorization.status).toEqual(303);

    const interactionPath = toPath(authorization.headers.location);
    const uid = interactionPath.split("/").at(-1) || "";

    const interaction = await agent.get(interactionPath);
    expect(interaction.status).toEqual(302);
    expect(interaction.headers.location).toEqual(
      `${config.appUi.baseUrl}/app/oauth/authorize/${uid}`,
    );

    return uid;
  };

  const followToCallback = async (
    agent: ReturnType<typeof request.agent>,
    location: string,
  ) => {
    let nextLocation = location;
    while (!nextLocation.startsWith(REDIRECT_URI)) {
      const response = await agent.get(toPath(nextLocation));
      expect(response.status).toEqual(303);
      nextLocation = response.headers.location;
    }
    return new URL(nextLocation).searchParams;
  };

  it("issues tokens for the MCP resource after the user confirms", async () => {
    const agent = request.agent(app);
    const { verifier, challenge } = createPkcePair();
    const uid = await openInteraction(agent, challenge, "recipes:read");

    const confirm = await agent
      .post(`/api/oauth/interaction/${uid}/confirm`)
      .type("form")
      .send({ token: session.token });
    expect(confirm.status).toEqual(303);

    const callbackParams = await followToCallback(
      agent,
      confirm.headers.location,
    );
    expect(callbackParams.get("state")).toEqual("state-value");
    expect(callbackParams.get("iss")).toEqual("http://oauth.test/api/oauth");

    const tokenResponse = await request(app)
      .post("/api/oauth/token")
      .type("form")
      .send({
        grant_type: "authorization_code",
        code: callbackParams.get("code"),
        redirect_uri: REDIRECT_URI,
        client_id: clientId,
        code_verifier: verifier,
        resource: MCP_RESOURCE,
      });
    expect(tokenResponse.status).toEqual(200);
    expect(tokenResponse.body.scope).toEqual("recipes:read");
    expect(tokenResponse.body.refresh_token).toEqual(expect.any(String));

    const provider = await getOAuthProvider();
    const accessToken = await provider.AccessToken.find(
      tokenResponse.body.access_token,
    );
    expect(accessToken?.accountId).toEqual(user.id);
    expect(accessToken?.aud).toEqual(MCP_RESOURCE);

    const grant = await prisma.oAuthRecord.findFirstOrThrow({
      where: { model: "Grant", userId: user.id, clientId },
    });
    expect(grant.clientName).toEqual("Test Agent");
    expect(grant.scopes).toEqual(["recipes:read"]);
    expect(grant.expiresAt?.getTime()).toBeGreaterThan(
      Date.now() + (OAUTH_IDLE_CONNECTION_LIFETIME_SECONDS - 60) * 1000,
    );
    expect(grant.expiresAt?.getTime()).toBeLessThanOrEqual(
      Date.now() + OAUTH_IDLE_CONNECTION_LIFETIME_SECONDS * 1000,
    );
  });

  it("gives a client with a secret a new refresh token at each refresh", async () => {
    const registration = await request(app)
      .post("/api/oauth/reg")
      .send({
        client_name: "Confidential Agent",
        redirect_uris: [REDIRECT_URI],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        application_type: "native",
      });
    expect(registration.status).toEqual(201);
    const confidentialClientId: string = registration.body.client_id;
    const clientSecret: string = registration.body.client_secret;
    otherClientIds.push(confidentialClientId);

    const agent = request.agent(app);
    const { verifier, challenge } = createPkcePair();
    const uid = await openInteraction(agent, challenge, "recipes:read", {
      client_id: confidentialClientId,
    });
    const confirm = await agent
      .post(`/api/oauth/interaction/${uid}/confirm`)
      .type("form")
      .send({ token: session.token });
    const callbackParams = await followToCallback(
      agent,
      confirm.headers.location,
    );

    const tokenResponse = await request(app)
      .post("/api/oauth/token")
      .auth(confidentialClientId, clientSecret)
      .type("form")
      .send({
        grant_type: "authorization_code",
        code: callbackParams.get("code"),
        redirect_uri: REDIRECT_URI,
        code_verifier: verifier,
      });
    expect(tokenResponse.status).toEqual(200);

    let refreshToken: string = tokenResponse.body.refresh_token;
    for (let refreshCount = 0; refreshCount < 2; refreshCount++) {
      const refreshResponse = await request(app)
        .post("/api/oauth/token")
        .auth(confidentialClientId, clientSecret)
        .type("form")
        .send({
          grant_type: "refresh_token",
          refresh_token: refreshToken,
        });
      expect(refreshResponse.status).toEqual(200);
      expect(refreshResponse.body.refresh_token).toEqual(expect.any(String));
      expect(refreshResponse.body.refresh_token).not.toEqual(refreshToken);
      refreshToken = refreshResponse.body.refresh_token;
    }
  });

  it("grants every scope when the client does not ask for any", async () => {
    const agent = request.agent(app);
    const { verifier, challenge } = createPkcePair();
    const uid = await openInteraction(agent, challenge);

    const confirm = await agent
      .post(`/api/oauth/interaction/${uid}/confirm`)
      .type("form")
      .send({ token: session.token });
    const callbackParams = await followToCallback(
      agent,
      confirm.headers.location,
    );

    const tokenResponse = await request(app)
      .post("/api/oauth/token")
      .type("form")
      .send({
        grant_type: "authorization_code",
        code: callbackParams.get("code"),
        redirect_uri: REDIRECT_URI,
        client_id: clientId,
        code_verifier: verifier,
      });
    expect(tokenResponse.status).toEqual(200);
    expect(tokenResponse.body.scope.split(" ").sort()).toEqual(
      [
        "mealPlans:read",
        "mealPlans:write",
        "recipes:read",
        "recipes:write",
        "shoppingLists:read",
        "shoppingLists:write",
        "sharing",
      ].sort(),
    );
  });

  it("sends a confirmation with an invalid RecipeSage session to the error page", async () => {
    const agent = request.agent(app);
    const { challenge } = createPkcePair();
    const uid = await openInteraction(agent, challenge, "recipes:read");

    const confirm = await agent
      .post(`/api/oauth/interaction/${uid}/confirm`)
      .type("form")
      .send({ token: "not-a-real-session" });

    expect(confirm.status).toEqual(302);
    expect(confirm.headers.location).toEqual(getOAuthErrorPageUrl());
  });

  it("sends a confirmation from a browser without the interaction cookie to the error page", async () => {
    const agent = request.agent(app);
    const { challenge } = createPkcePair();
    const uid = await openInteraction(agent, challenge, "recipes:read");

    const confirm = await request(app)
      .post(`/api/oauth/interaction/${uid}/confirm`)
      .type("form")
      .send({ token: session.token });

    expect(confirm.status).toEqual(302);
    expect(confirm.headers.location).toEqual(getOAuthErrorPageUrl());
  });

  it("keeps the earlier connection when the same app connects again", async () => {
    const connect = async () => {
      const agent = request.agent(app);
      const { challenge } = createPkcePair();
      const uid = await openInteraction(agent, challenge, "recipes:read");
      const confirm = await agent
        .post(`/api/oauth/interaction/${uid}/confirm`)
        .type("form")
        .send({ token: session.token });
      await followToCallback(agent, confirm.headers.location);
    };

    const countGrants = () =>
      prisma.oAuthRecord.count({
        where: { model: "Grant", userId: user.id, clientId },
      });

    const grantCountBefore = await countGrants();
    await connect();
    await connect();

    expect(await countGrants()).toEqual(grantCountBefore + 2);
  });

  it("returns access_denied when the user denies the request", async () => {
    const agent = request.agent(app);
    const { challenge } = createPkcePair();
    const uid = await openInteraction(agent, challenge, "recipes:read");

    const abort = await agent
      .post(`/api/oauth/interaction/${uid}/abort`)
      .type("form")
      .send({});
    expect(abort.status).toEqual(303);

    const callbackParams = await followToCallback(
      agent,
      abort.headers.location,
    );
    expect(callbackParams.get("error")).toEqual("access_denied");
    expect(callbackParams.get("code")).toBeNull();
  });

  it("rejects a code exchange with the wrong PKCE verifier", async () => {
    const agent = request.agent(app);
    const { challenge } = createPkcePair();
    const uid = await openInteraction(agent, challenge, "recipes:read");

    const confirm = await agent
      .post(`/api/oauth/interaction/${uid}/confirm`)
      .type("form")
      .send({ token: session.token });
    const callbackParams = await followToCallback(
      agent,
      confirm.headers.location,
    );

    const tokenResponse = await request(app)
      .post("/api/oauth/token")
      .type("form")
      .send({
        grant_type: "authorization_code",
        code: callbackParams.get("code"),
        redirect_uri: REDIRECT_URI,
        client_id: clientId,
        code_verifier: createPkcePair().verifier,
      });
    expect(tokenResponse.status).toEqual(400);
    expect(tokenResponse.body.error).toEqual("invalid_grant");
  });

  it("requires PKCE", async () => {
    const agent = request.agent(app);
    const authorization = await startAuthorization(agent, {
      scope: "recipes:read",
    });

    expect(authorization.status).toEqual(303);
    const callbackParams = new URL(authorization.headers.location).searchParams;
    expect(callbackParams.get("error")).toEqual("invalid_request");
  });

  it("rejects resources other than the MCP server", async () => {
    const agent = request.agent(app);
    const { challenge } = createPkcePair();
    const authorization = await startAuthorization(agent, {
      scope: "recipes:read",
      code_challenge: challenge,
      code_challenge_method: "S256",
      resource: "https://attacker.example/api",
    });

    expect(authorization.status).toEqual(303);
    const callbackParams = new URL(authorization.headers.location).searchParams;
    expect(callbackParams.get("error")).toEqual("invalid_target");
  });
});
