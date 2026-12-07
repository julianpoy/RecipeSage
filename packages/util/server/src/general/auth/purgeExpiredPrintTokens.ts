import { prisma } from "@recipesage/prisma";
import * as Sentry from "@sentry/node";
import { config, Environment } from "../config";

const PURGE_PERIOD_MINUTES = 60;
const PURGE_PERIOD_VARIANCE_MS = Math.floor(Math.random() * 60 * 1000);

export const purgeExpiredPrintTokens = async () => {
  await prisma.printToken.deleteMany({
    where: {
      expiresAt: {
        lt: new Date(),
      },
    },
  });
};

export const setupPurgeExpiredPrintTokensInterval = () => {
  if (config.environment === Environment.Test) return;

  const time = PURGE_PERIOD_MINUTES * 60 * 1000;
  setInterval(() => {
    purgeExpiredPrintTokens().catch((e) => {
      Sentry.captureException(e);
    });
  }, time + PURGE_PERIOD_VARIANCE_MS);
};
