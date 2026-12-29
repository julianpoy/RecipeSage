import { prisma, SessionDTO, sessionDTOSchema } from "@recipesage/prisma";
import { publicProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  SessionType,
  consumePasswordResetToken,
  generateSession,
  validatePasswordHash,
} from "@recipesage/util/server/general";

const createInvalidTokenError = () =>
  new TRPCError({
    code: "NOT_FOUND",
    message: "This sign in is no longer valid, please sign in again",
  });

export const confirmExistingPassword = publicProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/users/confirmExistingPassword",
      tags: ["users"],
      summary:
        "Keep the existing password of an account after a Google or Apple sign in",
      protect: false,
      errorResponses: {
        400: "Invalid input data",
        403: "The password provided is incorrect",
        404: "The sign in is no longer valid",
        500: "Internal server error",
      },
    },
  })
  .input(
    z.object({
      token: z.string(),
      password: z.string().max(1000),
    }),
  )
  .output(sessionDTOSchema)
  .mutation(async ({ input }) => {
    return prisma.$transaction(async (tx) => {
      const user = await consumePasswordResetToken(input.token, tx);
      if (!user?.passwordHash || !user.passwordSalt || !user.passwordVersion) {
        throw createInvalidTokenError();
      }

      const isPasswordValid = await validatePasswordHash(input.password, {
        passwordHash: user.passwordHash,
        passwordSalt: user.passwordSalt,
        passwordVersion: user.passwordVersion,
      });

      if (!isPasswordValid) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "The password provided is incorrect",
        });
      }

      const { count } = await tx.user.updateMany({
        where: {
          id: user.id,
          email: user.email,
          passwordHash: user.passwordHash,
        },
        data: {
          emailVerifiedAt: new Date(),
        },
      });
      if (count === 0) throw createInvalidTokenError();

      const session = await generateSession(user.id, SessionType.User, tx);

      return {
        token: session.token,
        userId: session.userId,
        email: user.email,
        isNewUser: false,
      } satisfies SessionDTO;
    });
  });
