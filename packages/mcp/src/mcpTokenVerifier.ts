import {
  OAuthError,
  OAuthErrorCode,
  type AuthInfo,
  type OAuthTokenVerifier,
} from "@modelcontextprotocol/server";
import * as Sentry from "@sentry/node";
import { prisma } from "@recipesage/prisma";
import {
  getMcpResourceUrl,
  getOAuthProvider,
  OAUTH_IDLE_CONNECTION_LIFETIME_SECONDS,
  PERSONAL_ACCESS_TOKEN_PREFIX,
  validatePersonalAccessToken,
} from "@recipesage/util/server/general";
import { isOAuthScope } from "@recipesage/util/shared";

const PERSONAL_ACCESS_TOKEN_CLIENT_ID = "personal-access-token";
const NEVER_EXPIRING_TOKEN_REPORTED_EXPIRY_SECONDS = 60 * 60;

const toEpochSeconds = (date: Date) => Math.floor(date.getTime() / 1000);

const invalidTokenError = () =>
  new OAuthError(OAuthErrorCode.InvalidToken, "Token is not valid");

const verifyPersonalAccessToken = async (token: string): Promise<AuthInfo> => {
  const personalAccessToken = await validatePersonalAccessToken(token);
  if (!personalAccessToken) throw invalidTokenError();

  return {
    token,
    clientId: PERSONAL_ACCESS_TOKEN_CLIENT_ID,
    scopes: personalAccessToken.scopes.filter(isOAuthScope),
    expiresAt: personalAccessToken.expiresAt
      ? toEpochSeconds(personalAccessToken.expiresAt)
      : toEpochSeconds(new Date()) +
        NEVER_EXPIRING_TOKEN_REPORTED_EXPIRY_SECONDS,
    resource: new URL(getMcpResourceUrl()),
    extra: {
      userId: personalAccessToken.userId,
    },
  };
};

const verifyOAuthAccessToken = async (token: string): Promise<AuthInfo> => {
  const provider = await getOAuthProvider();
  const accessToken = await provider.AccessToken.find(token);
  if (
    !accessToken ||
    !accessToken.accountId ||
    !accessToken.clientId ||
    !accessToken.grantId ||
    typeof accessToken.aud !== "string"
  ) {
    throw invalidTokenError();
  }

  prisma.oAuthRecord
    .updateMany({
      where: {
        model: "Grant",
        id: accessToken.grantId,
      },
      data: {
        lastUsedAt: new Date(),
        expiresAt: new Date(
          Date.now() + OAUTH_IDLE_CONNECTION_LIFETIME_SECONDS * 1000,
        ),
      },
    })
    .catch((err) => {
      Sentry.captureException(err);
    });

  return {
    token,
    clientId: accessToken.clientId,
    scopes: (accessToken.scope || "").split(" ").filter(isOAuthScope),
    expiresAt: accessToken.exp,
    resource: new URL(accessToken.aud),
    extra: {
      userId: accessToken.accountId,
    },
  };
};

export const mcpTokenVerifier: OAuthTokenVerifier = {
  verifyAccessToken: (token) =>
    token.startsWith(PERSONAL_ACCESS_TOKEN_PREFIX)
      ? verifyPersonalAccessToken(token)
      : verifyOAuthAccessToken(token),
};
