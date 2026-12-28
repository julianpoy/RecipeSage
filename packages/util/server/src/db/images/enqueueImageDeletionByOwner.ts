import { prisma, type PrismaTransactionClient } from "@recipesage/prisma";
import { enqueueImageDeletion } from "../../general/queue/imageDeletion/enqueueImageDeletion";

const IMAGE_LOOKUP_BATCH_SIZE = 1000;

export const enqueueImageDeletionByOwner = async (
  imageIds: string[],
  tx: PrismaTransactionClient = prisma,
) => {
  const uniqueImageIds = [...new Set(imageIds)];

  const imageIdsByOwnerUserId = new Map<string | null, string[]>();
  for (
    let idx = 0;
    idx < uniqueImageIds.length;
    idx += IMAGE_LOOKUP_BATCH_SIZE
  ) {
    const images = await tx.image.findMany({
      where: {
        id: {
          in: uniqueImageIds.slice(idx, idx + IMAGE_LOOKUP_BATCH_SIZE),
        },
      },
      select: {
        id: true,
        userId: true,
      },
    });

    for (const image of images) {
      const ownerImageIds = imageIdsByOwnerUserId.get(image.userId) ?? [];
      ownerImageIds.push(image.id);
      imageIdsByOwnerUserId.set(image.userId, ownerImageIds);
    }
  }

  for (const [ownerUserId, ownerImageIds] of imageIdsByOwnerUserId) {
    await enqueueImageDeletion(ownerImageIds, ownerUserId);
  }
};
