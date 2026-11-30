import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import {
  prisma,
  personalAccessTokenSummary,
  personalAccessTokenSummarySchema,
} from "@recipesage/prisma";
import { isOAuthScope, OAUTH_SCOPES } from "@recipesage/util/shared";

export const getPersonalAccessTokens = authenticatedProcedure
  .output(
    z.array(
      personalAccessTokenSummarySchema.extend({
        scopes: z.array(z.enum(OAUTH_SCOPES)),
      }),
    ),
  )
  .query(async ({ ctx }) => {
    const personalAccessTokens = await prisma.personalAccessToken.findMany({
      where: {
        userId: ctx.session.userId,
      },
      ...personalAccessTokenSummary,
      orderBy: {
        createdAt: "desc",
      },
    });

    return personalAccessTokens.map((personalAccessToken) => ({
      ...personalAccessToken,
      scopes: personalAccessToken.scopes.filter(isOAuthScope),
    }));
  });
