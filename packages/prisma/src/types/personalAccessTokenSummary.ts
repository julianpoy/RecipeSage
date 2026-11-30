import type { Prisma } from "../prisma/generated/client";
import { z } from "zod";

export const personalAccessTokenSummary = {
  select: {
    id: true,
    name: true,
    scopes: true,
    expiresAt: true,
    lastUsedAt: true,
    createdAt: true,
  },
} satisfies Prisma.PersonalAccessTokenFindFirstArgs;

export type PersonalAccessTokenSummary = Prisma.PersonalAccessTokenGetPayload<
  typeof personalAccessTokenSummary
>;

export const personalAccessTokenSummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  scopes: z.array(z.string()),
  expiresAt: z.date().nullable(),
  lastUsedAt: z.date().nullable(),
  createdAt: z.date(),
});

const _checkSchemaSatisfiesType = {} as z.infer<
  typeof personalAccessTokenSummarySchema
> satisfies PersonalAccessTokenSummary;
const _checkTypeSatisfiesSchema =
  {} as PersonalAccessTokenSummary satisfies z.infer<
    typeof personalAccessTokenSummarySchema
  >;
