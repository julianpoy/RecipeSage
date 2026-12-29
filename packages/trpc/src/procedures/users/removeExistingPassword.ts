import { prisma, SessionDTO, sessionDTOSchema } from "@recipesage/prisma";
import { publicProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  SessionType,
  consumePasswordResetToken,
  generateSession,
  revokeUserAppAccess,
  revokeUserSessions,
} from "@recipesage/util/server/general";

const createInvalidTokenError = () =>
  new TRPCError({
    code: "NOT_FOUND",
    message: "This sign in is no longer valid, please sign in again",
  });

export const removeExistingPassword = publicProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/users/removeExistingPassword",
      tags: ["users"],
      summary:
        "Remove the existing password, sessions, access tokens, and connected apps of an account after a Google or Apple sign in",
      protect: false,
      errorResponses: {
        400: "Invalid input data",
        404: "The sign in is no longer valid",
        500: "Internal server error",
      },
    },
  })
  .input(
    z.object({
      token: z.string(),
    }),
  )
  .output(sessionDTOSchema)
  .mutation(async ({ input }) => {
    return prisma.$transaction(async (tx) => {
      const user = await consumePasswordResetToken(input.token, tx);
      if (!user) throw createInvalidTokenError();

      const { count } = await tx.user.updateMany({
        where: {
          id: user.id,
          email: user.email,
        },
        data: {
          passwordHash: null,
          passwordSalt: null,
          passwordVersion: null,
          emailVerifiedAt: new Date(),
        },
      });
      if (count === 0) throw createInvalidTokenError();

      await revokeUserSessions(user.id, tx);
      await revokeUserAppAccess(user.id, tx);

      const session = await generateSession(user.id, SessionType.User, tx);

      return {
        token: session.token,
        userId: session.userId,
        email: user.email,
        isNewUser: false,
      } satisfies SessionDTO;
    });
  });
