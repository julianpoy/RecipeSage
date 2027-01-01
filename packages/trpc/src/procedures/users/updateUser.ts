import { z } from "zod";
import { authenticatedProcedure } from "../../trpc";
import {
  broadcastWSEventIgnoringErrors,
  config,
  revokeUserAppAccess,
  revokeUserSessions,
  sanitizeUserEmail,
  saveUserPasswordHash,
  validatePasswordHash,
  WSBroadcastEventType,
} from "@recipesage/util/server/general";
import { prisma } from "@recipesage/prisma";
import { TRPCError } from "@trpc/server";
import {
  getFriendshipUserIds,
  markRecipesForResync,
} from "@recipesage/util/server/db";

export const updateUser = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/users/updateUser",
      tags: ["users"],
      summary: "Update the caller's name, email, and/or password",
      protect: true,
      errorResponses: {
        400: "Invalid input data",
        401: "Must be logged in",
        403: "The current password is missing or incorrect",
        409: "That email address is already in use by another account",
        412: "The account has no password, and one must be set to change the email",
        500: "Internal server error",
      },
    },
  })
  .input(
    z.object({
      name: z.string().min(1).max(254).optional(),
      email: z.email().min(1).max(254).optional(),
      password: z.string().min(6).max(1000).optional(),
      currentPassword: z.string().max(1000).optional(),
      disconnectApps: z.boolean().default(false),
    }),
  )
  .output(z.string())
  .mutation(async ({ input, ctx }): Promise<string> => {
    await prisma.$transaction(
      async (tx) => {
        const user = await tx.user.findUniqueOrThrow({
          where: {
            id: ctx.session.userId,
          },
          select: {
            email: true,
            passwordHash: true,
            passwordSalt: true,
            passwordVersion: true,
          },
        });

        const allowMissingCurrentPassword =
          config.passwordReset.useLegacyLinks &&
          input.currentPassword === undefined;

        if (
          (input.email || input.password) &&
          user.passwordHash &&
          user.passwordSalt &&
          user.passwordVersion &&
          !allowMissingCurrentPassword
        ) {
          const isPasswordValid = await validatePasswordHash(
            input.currentPassword ?? "",
            {
              passwordHash: user.passwordHash,
              passwordSalt: user.passwordSalt,
              passwordVersion: user.passwordVersion,
            },
          );

          if (!isPasswordValid) {
            throw new TRPCError({
              code: "FORBIDDEN",
              message: "The current password provided is incorrect",
            });
          }
        }

        if (input.name) {
          await tx.user.update({
            where: {
              id: ctx.session.userId,
            },
            data: {
              name: input.name,
            },
          });

          await markRecipesForResync(
            {
              fromUserId: ctx.session.userId,
            },
            tx,
          );
        }

        if (input.email) {
          const sanitizedEmail = sanitizeUserEmail(input.email);
          const isEmailChanged = sanitizedEmail !== user.email;

          if (isEmailChanged && !user.passwordHash && !input.password) {
            throw new TRPCError({
              code: "PRECONDITION_FAILED",
              message: "A password must be set to change the email address",
            });
          }

          const existingUser = await tx.user.findFirst({
            where: {
              id: {
                not: ctx.session.userId,
              },
              email: sanitizedEmail,
            },
            select: {
              id: true,
            },
          });
          if (existingUser) {
            throw new TRPCError({
              code: "CONFLICT",
              message:
                "That email address is already in use by another account",
            });
          }

          await tx.user.update({
            where: {
              id: ctx.session.userId,
            },
            data: {
              email: sanitizedEmail,
              emailVerifiedAt: isEmailChanged ? null : undefined,
            },
          });

          if (isEmailChanged) {
            await tx.passwordResetToken.deleteMany({
              where: {
                userId: ctx.session.userId,
              },
            });
          }
        }

        if (input.password) {
          await saveUserPasswordHash(ctx.session.userId, input.password, tx);

          if (user.passwordHash || !input.email) {
            await revokeUserSessions(ctx.session.userId, tx);
          }

          if (input.disconnectApps) {
            await revokeUserAppAccess(ctx.session.userId, tx);
          }
        }
      },
      {
        timeout: 30000,
      },
    );

    if (input.name) {
      const { friends } = await getFriendshipUserIds(ctx.session.userId);
      for (const friendId of friends) {
        broadcastWSEventIgnoringErrors(
          friendId,
          WSBroadcastEventType.FriendshipsUpdated,
          {},
        );
      }
    }

    return "Updated";
  });
