import { z } from "zod";
import { AuthenticationEnforcement } from "../../authenticationEnforcement";
import { defineHandler } from "../../defineHandler";
import { prisma } from "@recipesage/prisma";
import {
  getOAuthClientDisplayInfo,
  getOAuthErrorPageUrl,
  getOAuthResourceServers,
  resolveRequestedOAuthScopes,
  validateSession,
} from "@recipesage/util/server/general";
import { isOAuthScope } from "@recipesage/util/shared";
import { getMatchingOAuthInteraction } from "./getMatchingOAuthInteraction";

const OIDC_SCOPES = ["openid", "offline_access"];
const CLIENT_NAME_MAX_LENGTH = 255;

const schema = {
  params: z.object({
    uid: z.string().min(1).max(255),
  }),
  body: z.object({
    token: z.string().min(1).max(255),
  }),
};

const resolveRequestedResources = (resourceParam: unknown) => {
  if (typeof resourceParam === "string") return [resourceParam];
  if (Array.isArray(resourceParam)) {
    return resourceParam.filter(
      (resource): resource is string => typeof resource === "string",
    );
  }

  const defaultResourceServer = getOAuthResourceServers().find(
    (resourceServer) => resourceServer.isDefaultResource,
  );
  return defaultResourceServer ? [defaultResourceServer.url] : [];
};

export const interactionConfirmHandler = defineHandler(
  {
    schema,
    authentication: AuthenticationEnforcement.None,
    rateLimit: "auth",
  },
  async (req, res) => {
    res.set("cache-control", "no-store");

    const session = await validateSession(req.body.token);
    if (!session) {
      res.redirect(getOAuthErrorPageUrl());
      return;
    }

    const matchingInteraction = await getMatchingOAuthInteraction(req, res);
    if (!matchingInteraction) {
      res.redirect(getOAuthErrorPageUrl());
      return;
    }
    const { provider, interaction } = matchingInteraction;

    const clientId = z.string().safeParse(interaction.params.client_id);
    if (!clientId.success) {
      res.redirect(getOAuthErrorPageUrl());
      return;
    }

    const clientDisplayInfo = await getOAuthClientDisplayInfo(
      provider,
      clientId.data,
      interaction.params.redirect_uri,
    );
    if (!clientDisplayInfo) {
      res.redirect(getOAuthErrorPageUrl());
      return;
    }

    const grant = new provider.Grant({
      accountId: session.userId,
      clientId: clientId.data,
    });

    const requestedScopeParam = interaction.params.scope;
    const requestedScopes =
      typeof requestedScopeParam === "string"
        ? requestedScopeParam.split(" ").filter((scope) => scope.length > 0)
        : [];

    const requestedOidcScopes = requestedScopes.filter((scope) =>
      OIDC_SCOPES.includes(scope),
    );
    if (requestedOidcScopes.length) {
      grant.addOIDCScope(requestedOidcScopes.join(" "));
    }

    const grantedScopes = resolveRequestedOAuthScopes(requestedScopeParam);

    if (!requestedScopes.some(isOAuthScope)) {
      interaction.params.scope = [...requestedScopes, ...grantedScopes].join(
        " ",
      );
      await interaction.persist();
    }

    for (const resource of resolveRequestedResources(
      interaction.params.resource,
    )) {
      grant.addResourceScope(resource, grantedScopes.join(" "));
    }

    const grantId = await grant.save();

    const clientName = (
      clientDisplayInfo.clientName ||
      clientDisplayInfo.clientHost ||
      clientDisplayInfo.redirectTarget ||
      clientId.data
    ).substring(0, CLIENT_NAME_MAX_LENGTH);

    await prisma.oAuthRecord.updateMany({
      where: {
        model: "Grant",
        id: grantId,
      },
      data: {
        clientName,
        scopes: grantedScopes,
      },
    });

    await provider.interactionFinished(
      req,
      res,
      {
        login: {
          accountId: session.userId,
          remember: false,
        },
        consent: {
          grantId,
        },
      },
      {
        mergeWithLastSubmission: false,
      },
    );
  },
);
