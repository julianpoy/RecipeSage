import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { prisma } from "@recipesage/prisma";
import { OAUTH_SCOPES } from "@recipesage/util/shared";

export const getOAuthConnections = authenticatedProcedure
  .output(
    z.array(
      z.object({
        id: z.string(),
        clientId: z.string().nullable(),
        clientName: z.string().nullable(),
        scopes: z.array(z.enum(OAUTH_SCOPES)),
        createdAt: z.date(),
        lastUsedAt: z.date().nullable(),
      }),
    ),
  )
  .query(async ({ ctx }) => {
    const grants = await prisma.oAuthRecord.findMany({
      where: {
        userId: ctx.session.userId,
        model: "Grant",
        OR: [
          {
            expiresAt: null,
          },
          {
            expiresAt: {
              gt: new Date(),
            },
          },
        ],
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return grants.map((grant) => {
      return {
        id: grant.id,
        clientId: grant.clientId,
        clientName: grant.clientName,
        scopes: OAUTH_SCOPES.filter((scope) => grant.scopes.includes(scope)),
        createdAt: grant.createdAt,
        lastUsedAt: grant.lastUsedAt,
      };
    });
  });
