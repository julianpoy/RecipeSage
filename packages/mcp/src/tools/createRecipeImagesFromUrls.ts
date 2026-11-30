import { TRPCError } from "@trpc/server";
import pLimit from "p-limit";
import { MULTIPLE_IMAGES_UNLOCKED_LIMIT } from "@recipesage/util/server/capabilities";
import type { McpToolContext } from "../McpToolContext";

const CONCURRENT_IMAGE_DOWNLOADS = 2;

const UNUSABLE_IMAGE_URL_ERROR_CODES: TRPCError["code"][] = [
  "BAD_REQUEST",
  "UNSUPPORTED_MEDIA_TYPE",
];

const isUnusableImageUrlError = (e: unknown) =>
  e instanceof TRPCError && UNUSABLE_IMAGE_URL_ERROR_CODES.includes(e.code);

export const createRecipeImagesFromUrls = async (
  trpc: McpToolContext["trpc"],
  imageUrls: string[],
  existingImageCount: number,
) => {
  if (!imageUrls.length) {
    return {
      imageIds: [],
      failedImageUrls: [],
      skippedImageUrls: [],
    };
  }

  const capabilities = await trpc.users.getMyCapabilities();
  const imageLimit = capabilities.multipleImages
    ? MULTIPLE_IMAGES_UNLOCKED_LIMIT
    : 1;
  const availableImageSlots = Math.max(0, imageLimit - existingImageCount);

  const imageUrlsToStore = imageUrls.slice(0, availableImageSlots);
  const skippedImageUrls = imageUrls.slice(availableImageSlots);

  const limit = pLimit(CONCURRENT_IMAGE_DOWNLOADS);
  const results = await Promise.all(
    imageUrlsToStore.map((url) =>
      limit(async () => {
        try {
          const image = await trpc.images.createRecipeImageFromUrl({ url });
          return { url, imageId: image.id };
        } catch (e) {
          if (!isUnusableImageUrlError(e)) throw e;
          return { url, imageId: null };
        }
      }),
    ),
  );

  return {
    imageIds: results.flatMap((result) =>
      result.imageId ? [result.imageId] : [],
    ),
    failedImageUrls: results
      .filter((result) => !result.imageId)
      .map((result) => result.url),
    skippedImageUrls,
  };
};
