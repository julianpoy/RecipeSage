import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  getOAuthClientDisplayInfo,
  getOAuthProvider,
  resolveRequestedOAuthScopes,
} from "@recipesage/util/server/general";
import { OAUTH_SCOPES } from "@recipesage/util/shared";

export const getOAuthInteraction = authenticatedProcedure
  .input(
    z.object({
      uid: z.string().min(1).max(255),
    }),
  )
  .output(
    z.object({
      clientId: z.string(),
      clientName: z.string().nullable(),
      clientUri: z.string().nullable(),
      clientHost: z.string().nullable(),
      redirectTarget: z.string().nullable(),
      scopes: z.array(z.enum(OAUTH_SCOPES)),
    }),
  )
  .query(async ({ input }) => {
    const provider = await getOAuthProvider();

    const interaction = await provider.Interaction.find(input.uid);
    if (!interaction) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Authorization request not found or expired",
      });
    }

    const clientId = z.string().safeParse(interaction.params.client_id);
    if (!clientId.success) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Authorization request has no client",
      });
    }

    const clientDisplayInfo = await getOAuthClientDisplayInfo(
      provider,
      clientId.data,
      interaction.params.redirect_uri,
    );
    if (!clientDisplayInfo) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Client not found",
      });
    }

    return {
      ...clientDisplayInfo,
      scopes: resolveRequestedOAuthScopes(interaction.params.scope),
    };
  });
