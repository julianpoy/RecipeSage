import { prisma } from "@recipesage/prisma";
import * as Sentry from "@sentry/node";
import { config, Environment } from "../config";

const PURGE_PERIOD_MINUTES = 60;
const EXPIRED_PERSONAL_ACCESS_TOKEN_RETENTION_DAYS = 30;
const UNUSED_OAUTH_CLIENT_RETENTION_DAYS = 30;
const USED_REFRESH_TOKEN_RETENTION_DAYS = 1;
const PURGE_PERIOD_VARIANCE_MS = Math.floor(Math.random() * 60 * 1000);

const daysAgo = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date;
};

export const purgeStaleOAuthRecordsAndPersonalAccessTokens = async () => {
  await prisma.oAuthRecord.deleteMany({
    where: {
      expiresAt: {
        lt: new Date(),
      },
    },
  });

  await prisma.oAuthRecord.deleteMany({
    where: {
      model: "RefreshToken",
      consumedAt: {
        lt: daysAgo(USED_REFRESH_TOKEN_RETENTION_DAYS),
      },
    },
  });

  await prisma.$executeRaw`
    DELETE FROM "OAuthRecords" AS client
    WHERE client.model = 'Client'
      AND client."createdAt" < ${daysAgo(UNUSED_OAUTH_CLIENT_RETENTION_DAYS)}
      AND NOT EXISTS (
        SELECT 1 FROM "OAuthRecords" AS grant_record
        WHERE grant_record.model = 'Grant'
          AND grant_record."clientId" = client.id
      )
  `;

  await prisma.personalAccessToken.deleteMany({
    where: {
      expiresAt: {
        lt: daysAgo(EXPIRED_PERSONAL_ACCESS_TOKEN_RETENTION_DAYS),
      },
    },
  });
};

export const setupPurgeStaleOAuthRecordsAndPersonalAccessTokensInterval =
  () => {
    if (config.environment === Environment.Test) return;

    const time = PURGE_PERIOD_MINUTES * 60 * 1000;
    setInterval(() => {
      purgeStaleOAuthRecordsAndPersonalAccessTokens().catch((e) => {
        Sentry.captureException(e);
      });
    }, time + PURGE_PERIOD_VARIANCE_MS);
  };
