import { prisma } from "@recipesage/prisma";
import * as Sentry from "@sentry/node";
import { hashPersonalAccessToken } from "./hashPersonalAccessToken";

const LAST_USED_UPDATE_INTERVAL_MS = 5 * 60 * 1000;

export async function validatePersonalAccessToken(token: string) {
  const personalAccessToken = await prisma.personalAccessToken.findUnique({
    where: {
      tokenHash: hashPersonalAccessToken(token),
    },
  });

  if (
    !personalAccessToken ||
    (personalAccessToken.expiresAt &&
      personalAccessToken.expiresAt < new Date())
  ) {
    return undefined;
  }

  const lastUsedUpdateThreshold = Date.now() - LAST_USED_UPDATE_INTERVAL_MS;
  if (
    !personalAccessToken.lastUsedAt ||
    personalAccessToken.lastUsedAt.getTime() < lastUsedUpdateThreshold
  ) {
    prisma.personalAccessToken
      .update({
        where: {
          id: personalAccessToken.id,
        },
        data: {
          lastUsedAt: new Date(),
        },
      })
      .catch((err) => {
        Sentry.captureException(err);
      });
  }

  return personalAccessToken;
}
