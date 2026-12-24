import { prisma, type ProfileItemType } from "@recipesage/prisma";
import { isHandleValid, Capabilities } from "@recipesage/util/shared";
import { userHasCapability } from "@recipesage/util/server/capabilities";
import { TRPCError } from "@trpc/server";
import { lockUsers, markRecipesForResync } from "@recipesage/util/server/db";
import {
  broadcastRecipeSharesUpdated,
  enqueueImageDeletion,
} from "@recipesage/util/server/general";
import * as Sentry from "@sentry/node";
import { getActiveFriendsOnlyItems } from "./getActiveFriendsOnlyItems";
import { updateSharesOfFriendsOnlyItems } from "./updateSharesOfFriendsOnlyItems";

const MAX_PROFILE_IMAGES = 10;

export const saveProfile = async (
  userId: string,
  input: {
    name?: string;
    handle?: string;
    enableProfile?: boolean;
    profileItems?: {
      title: string;
      type: ProfileItemType;
      recipeId?: string | null;
      labelId?: string | null;
      visibility: "public" | "friends-only";
    }[];
    profileImageIds?: string[];
  },
  // TODO(old-apps): Remove this option together with updateMyProfile
  { savesFriendsOnlyItems }: { savesFriendsOnlyItems: boolean },
): Promise<string> => {
  if (input.handle !== undefined && !isHandleValid(input.handle)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Handle must only contain A-z 0-9 _ .",
    });
  }

  const handle = input.handle?.toLowerCase();
  const hasIncompleteItem = input.profileItems?.some(
    (item) =>
      (item.type === "recipe" && !item.recipeId) ||
      (item.type === "label" && !item.labelId),
  );
  if (hasIncompleteItem) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Recipe and label items need a recipeId or a labelId",
    });
  }

  let allowedProfileImageIds = input.profileImageIds;
  if (input.profileImageIds && input.profileImageIds.length > 0) {
    const images = await prisma.image.findMany({
      where: {
        id: {
          in: input.profileImageIds,
        },
        userId,
      },
      select: {
        id: true,
        createdAt: true,
      },
    });
    const imagesById = new Map(images.map((image) => [image.id, image]));

    allowedProfileImageIds = input.profileImageIds.filter((imageId) =>
      imagesById.has(imageId),
    );

    if (allowedProfileImageIds.length > 1) {
      const canUploadMultipleImages = await userHasCapability(
        userId,
        Capabilities.MultipleImages,
      );

      if (!canUploadMultipleImages) {
        const oneDayMs = 24 * 60 * 60 * 1000;
        allowedProfileImageIds = allowedProfileImageIds.filter(
          (imageId, idx) => {
            const image = imagesById.get(imageId);
            if (!image) return false;
            return (
              idx === 0 || image.createdAt.getTime() + oneDayMs < Date.now()
            );
          },
        );
      }
    }
  }

  if (allowedProfileImageIds) {
    allowedProfileImageIds = allowedProfileImageIds.slice(
      0,
      MAX_PROFILE_IMAGES,
    );
  }

  const previousProfileImages = await prisma.userProfileImage.findMany({
    where: {
      userId,
    },
    select: {
      imageId: true,
    },
  });

  const changedShares = await prisma.$transaction(
    async (tx) => {
      await lockUsers([userId], tx);
      const previousFriendsOnlyItems = savesFriendsOnlyItems
        ? await getActiveFriendsOnlyItems(userId, tx)
        : [];

      if (handle !== undefined) {
        const existingUser = await tx.user.findFirst({
          where: {
            id: {
              not: userId,
            },
            handle,
          },
          select: {
            id: true,
          },
        });
        if (existingUser) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "That handle is already in use by another account",
          });
        }
      }

      await tx.user.update({
        where: {
          id: userId,
        },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(handle !== undefined ? { handle } : {}),
          ...(input.enableProfile !== undefined
            ? { enableProfile: input.enableProfile }
            : {}),
        },
      });

      if (input.name !== undefined) {
        await markRecipesForResync(
          {
            fromUserId: userId,
          },
          tx,
        );
      }

      if (input.profileItems) {
        const recipeIds = input.profileItems.flatMap((profileItem) =>
          profileItem.recipeId ? [profileItem.recipeId] : [],
        );
        const labelIds = input.profileItems.flatMap((profileItem) =>
          profileItem.labelId ? [profileItem.labelId] : [],
        );

        if (recipeIds.length > 0) {
          const ownedRecipeCount = await tx.recipe.count({
            where: {
              id: { in: recipeIds },
              userId,
            },
          });
          if (ownedRecipeCount !== new Set(recipeIds).size) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "You can only pin your own recipes to your profile",
            });
          }
        }

        if (labelIds.length > 0) {
          const ownedLabelCount = await tx.label.count({
            where: {
              id: { in: labelIds },
              userId,
            },
          });
          if (ownedLabelCount !== new Set(labelIds).size) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "You can only pin your own labels to your profile",
            });
          }
        }

        await tx.profileItem.deleteMany({
          where: {
            userId,
            visibility: savesFriendsOnlyItems ? undefined : "public",
          },
        });

        await tx.profileItem.createMany({
          data: input.profileItems.map((profileItem, idx) => ({
            userId,
            title: profileItem.title,
            type: profileItem.type,
            recipeId: profileItem.recipeId ?? null,
            labelId: profileItem.labelId ?? null,
            visibility: profileItem.visibility,
            order: idx,
          })),
        });
      }

      if (allowedProfileImageIds) {
        await tx.userProfileImage.deleteMany({
          where: {
            userId,
          },
        });

        await tx.userProfileImage.createMany({
          data: allowedProfileImageIds.map((imageId, idx) => ({
            userId,
            imageId,
            order: idx,
          })),
        });
      }

      if (!savesFriendsOnlyItems) return [];

      return updateSharesOfFriendsOnlyItems(
        {
          userId,
          previousItems: previousFriendsOnlyItems,
          currentItems: await getActiveFriendsOnlyItems(userId, tx),
        },
        tx,
      );
    },
    {
      timeout: 30000,
    },
  );

  broadcastRecipeSharesUpdated(changedShares);

  if (allowedProfileImageIds) {
    const keptImageIds = new Set(allowedProfileImageIds);
    const removedImageIds = previousProfileImages
      .map((profileImage) => profileImage.imageId)
      .filter((imageId) => !keptImageIds.has(imageId));
    await enqueueImageDeletion(removedImageIds, userId).catch((e) => {
      Sentry.captureException(e);
    });
  }

  return "Updated";
};
