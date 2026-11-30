import { Provider, errors, interactionPolicy } from "oidc-provider";
import * as Sentry from "@sentry/node";
import { prisma } from "@recipesage/prisma";
import { z } from "zod";
import { config } from "../config";
import { OAuthPrismaAdapter } from "./OAuthPrismaAdapter";
import { OAUTH_IDLE_CONNECTION_LIFETIME_SECONDS } from "./OAUTH_IDLE_CONNECTION_LIFETIME_SECONDS";
import { getOAuthIssuerUrl } from "./getOAuthIssuerUrl";
import { getOAuthErrorPageUrl } from "./getOAuthErrorPageUrl";
import { getOAuthResourceServers } from "./getOAuthResourceServers";

const AUTHORIZATION_CODE_TTL_SECONDS = 60;
const INTERACTION_TTL_SECONDS = 60 * 60;
const SESSION_TTL_SECONDS = 10 * 60;

const RECIPESAGE_CONFIRMATION_CHECK = "recipesage_confirmation_required";

const buildInteractionPolicy = () => {
  const policy = interactionPolicy.base();

  policy
    .get("login")
    ?.checks.add(
      new interactionPolicy.Check(
        RECIPESAGE_CONFIRMATION_CHECK,
        "End-User must confirm every authorization request",
        (ctx) =>
          ctx.oidc.result?.login
            ? interactionPolicy.Check.NO_NEED_TO_PROMPT
            : interactionPolicy.Check.REQUEST_PROMPT,
      ),
    );

  return policy;
};

const rsaPrivateJwkSchema = z.object({
  kty: z.literal("RSA"),
  kid: z.string().min(1),
  alg: z.literal("RS256"),
  use: z.literal("sig"),
  n: z.string().min(1),
  e: z.string().min(1),
  d: z.string().min(1),
  p: z.string().min(1),
  q: z.string().min(1),
  dp: z.string().min(1),
  dq: z.string().min(1),
  qi: z.string().min(1),
});

const oauthServerSecretsSchema = z.object({
  jwks: z.object({
    keys: z.array(rsaPrivateJwkSchema).min(1),
  }),
  cookieKeys: z.array(z.string().min(32)).min(1),
});

const removeTrailingSlash = (value: string) => value.replace(/\/$/, "");

const createOAuthProvider = async () => {
  const secrets = oauthServerSecretsSchema.parse({
    jwks: JSON.parse(config.oauth.jwks),
    cookieKeys: config.oauth.cookieKeys,
  });
  const issuer = getOAuthIssuerUrl();

  const provider = new Provider(issuer, {
    adapter: OAuthPrismaAdapter,
    clients: [],
    jwks: secrets.jwks,
    cookies: {
      keys: secrets.cookieKeys,
      long: {
        httpOnly: true,
        sameSite: "lax",
        signed: true,
      },
      short: {
        httpOnly: true,
        sameSite: "lax",
        signed: true,
      },
    },
    claims: {
      openid: ["sub"],
    },
    async findAccount(_ctx, sub) {
      const userId = z.uuid().safeParse(sub);
      if (!userId.success) return undefined;

      const user = await prisma.user.findUnique({
        where: {
          id: userId.data,
        },
        select: {
          id: true,
        },
      });
      if (!user) return undefined;

      return {
        accountId: user.id,
        claims: () => ({
          sub: user.id,
        }),
      };
    },
    clientDefaults: {
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    },
    responseTypes: ["code"],
    pkce: {
      required: () => true,
    },
    features: {
      devInteractions: {
        enabled: false,
      },
      registration: {
        enabled: true,
        initialAccessToken: false,
        issueRegistrationAccessToken: false,
      },
      revocation: {
        enabled: true,
      },
      userinfo: {
        enabled: false,
      },
      rpInitiatedLogout: {
        enabled: false,
      },
      dPoP: {
        enabled: false,
      },
      clientIdMetadataDocument: {
        enabled: true,
        ack: "draft-03",
      },
      resourceIndicators: {
        enabled: true,
        defaultResource: (_ctx, _client, oneOf) =>
          oneOf ??
          getOAuthResourceServers().find(
            (resourceServer) => resourceServer.isDefaultResource,
          )?.url,
        useGrantedResource: () => true,
        getResourceServerInfo: (_ctx, resourceIndicator) => {
          const resourceServer = getOAuthResourceServers().find(
            (resourceServer) =>
              resourceServer.url === removeTrailingSlash(resourceIndicator),
          );
          if (!resourceServer) {
            throw new errors.InvalidTarget();
          }

          return {
            scope: resourceServer.scopes.join(" "),
            audience: resourceServer.url,
            accessTokenFormat: "opaque",
            accessTokenTTL: resourceServer.accessTokenTtlSeconds,
          };
        },
      },
    },
    interactions: {
      url: (_ctx, interaction) => `${issuer}/interaction/${interaction.uid}`,
      policy: buildInteractionPolicy(),
    },
    issueRefreshToken: (_ctx, client) =>
      client.grantTypeAllowed("refresh_token"),
    rotateRefreshToken: true,
    expiresWithSession: () => false,
    renderError: (ctx, out) => {
      ctx.redirect(getOAuthErrorPageUrl(out.error));
    },
    ttl: {
      AuthorizationCode: AUTHORIZATION_CODE_TTL_SECONDS,
      Grant: OAUTH_IDLE_CONNECTION_LIFETIME_SECONDS,
      Interaction: INTERACTION_TTL_SECONDS,
      Session: SESSION_TTL_SECONDS,
      RefreshToken: OAUTH_IDLE_CONNECTION_LIFETIME_SECONDS,
    },
  });

  provider.proxy = true;
  provider.on("server_error", (_ctx, error) => {
    Sentry.captureException(error);
  });

  return provider;
};

let providerPromise: Promise<Provider> | undefined;

export const getOAuthProvider = (): Promise<Provider> => {
  if (!providerPromise) {
    providerPromise = createOAuthProvider().catch((e) => {
      providerPromise = undefined;
      throw e;
    });
  }

  return providerPromise;
};
