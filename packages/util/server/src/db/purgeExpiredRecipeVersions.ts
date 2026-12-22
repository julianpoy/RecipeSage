import { prisma } from "@recipesage/prisma";
import * as Sentry from "@sentry/node";
import { config, Environment } from "../general/config";
import { enqueueImageDeletion } from "../general/queue/imageDeletion/enqueueImageDeletion";
import { hangingImageWhere } from "./hangingImageWhere";

const RECIPE_VERSION_RETENTION_YEARS = 1;
const PURGE_BATCH_SIZE = 500;
const PURGE_TRANSACTION_TIMEOUT_MS = 60000;
const PURGE_PERIOD_MINUTES = 60;
const PURGE_PERIOD_VARIANCE_MS = Math.floor(Math.random() * 60 * 1000);

const purgeExpiredRecipeVersionsBatch = (replacedBefore: Date) =>
  prisma.$transaction(
    async (tx) => {
      const expiredVersions = await tx.recipeVersion.findMany({
        where: {
          replacedAt: {
            lt: replacedBefore,
          },
        },
        take: PURGE_BATCH_SIZE,
        select: {
          id: true,
          recipeVersionImages: {
            select: {
              imageId: true,
            },
          },
        },
      });
      if (!expiredVersions.length) return 0;

      await tx.recipeVersion.deleteMany({
        where: {
          id: {
            in: expiredVersions.map((version) => version.id),
          },
        },
      });

      const imageIds = new Set(
        expiredVersions.flatMap((version) =>
          version.recipeVersionImages.map(
            (versionImage) => versionImage.imageId,
          ),
        ),
      );
      const hangingImages = await tx.image.findMany({
        where: {
          id: {
            in: [...imageIds],
          },
          userId: {
            not: null,
          },
          ...hangingImageWhere,
        },
        select: {
          id: true,
          userId: true,
        },
      });

      const imageIdsByUserId = new Map<string | null, string[]>();
      for (const image of hangingImages) {
        const userImageIds = imageIdsByUserId.get(image.userId) ?? [];
        userImageIds.push(image.id);
        imageIdsByUserId.set(image.userId, userImageIds);
      }
      for (const [userId, userImageIds] of imageIdsByUserId) {
        await enqueueImageDeletion(userImageIds, userId);
      }

      return expiredVersions.length;
    },
    {
      timeout: PURGE_TRANSACTION_TIMEOUT_MS,
    },
  );

export const purgeExpiredRecipeVersions = async () => {
  const replacedBefore = new Date();
  replacedBefore.setFullYear(
    replacedBefore.getFullYear() - RECIPE_VERSION_RETENTION_YEARS,
  );

  let purgedCount: number;
  do {
    purgedCount = await purgeExpiredRecipeVersionsBatch(replacedBefore);
  } while (purgedCount === PURGE_BATCH_SIZE);
};

export const setupPurgeExpiredRecipeVersionsInterval = () => {
  if (config.environment === Environment.Test) return;

  const time = PURGE_PERIOD_MINUTES * 60 * 1000;
  setInterval(() => {
    purgeExpiredRecipeVersions().catch((e) => {
      Sentry.captureException(e);
    });
  }, time + PURGE_PERIOD_VARIANCE_MS);
};
