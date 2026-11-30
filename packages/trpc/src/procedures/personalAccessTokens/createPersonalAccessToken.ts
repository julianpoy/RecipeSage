import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import {
  prisma,
  personalAccessTokenSummary,
  personalAccessTokenSummarySchema,
} from "@recipesage/prisma";
import { generatePersonalAccessToken } from "@recipesage/util/server/general";
import { isOAuthScope, OAUTH_SCOPES } from "@recipesage/util/shared";

export const createPersonalAccessToken = authenticatedProcedure
  .input(
    z.object({
      name: z.string().trim().min(1).max(100),
      scopes: z.array(z.enum(OAUTH_SCOPES)).min(1),
      expiresInDays: z
        .union([z.literal(30), z.literal(90), z.literal(365)])
        .nullable(),
    }),
  )
  .output(
    z.object({
      token: z.string(),
      personalAccessToken: personalAccessTokenSummarySchema.extend({
        scopes: z.array(z.enum(OAUTH_SCOPES)),
      }),
    }),
  )
  .mutation(async ({ ctx, input }) => {
    const { token, tokenHash } = generatePersonalAccessToken();

    let expiresAt: Date | null = null;
    if (input.expiresInDays) {
      expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + input.expiresInDays);
    }

    const personalAccessToken = await prisma.personalAccessToken.create({
      data: {
        userId: ctx.session.userId,
        name: input.name,
        tokenHash,
        scopes: OAUTH_SCOPES.filter((scope) => input.scopes.includes(scope)),
        expiresAt,
      },
      ...personalAccessTokenSummary,
    });

    return {
      token,
      personalAccessToken: {
        ...personalAccessToken,
        scopes: personalAccessToken.scopes.filter(isOAuthScope),
      },
    };
  });
