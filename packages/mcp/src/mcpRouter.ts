import express, { type RequestHandler } from "express";
import cors from "cors";
import * as Sentry from "@sentry/node";
import {
  createMcpHandler,
  ProtocolError,
  ProtocolErrorCode,
  type OAuthProtectedResourceMetadata,
} from "@modelcontextprotocol/server";
import { requireBearerAuth } from "@modelcontextprotocol/express";
import { toNodeHandler } from "@modelcontextprotocol/node";
import {
  config,
  consumeRateLimit,
  getMcpResourceUrl,
  getOAuthIssuerUrl,
  getRequestLanguage,
  MCP_MOUNT_PATH,
  resolveClientIp,
} from "@recipesage/util/server/general";
import { OAUTH_SCOPES } from "@recipesage/util/shared";
import { createMcpServer } from "./createMcpServer";
import { mcpAuthExtraSchema } from "./mcpAuthExtraSchema";
import { getMcpRateLimitKey } from "./getMcpRateLimitKey";
import { mcpTokenVerifier } from "./mcpTokenVerifier";

const MCP_REQUEST_BODY_LIMIT = "4mb";
const PROTECTED_RESOURCE_METADATA_PATH =
  "/.well-known/oauth-protected-resource";

const mcpResourceUrl = new URL(getMcpResourceUrl());
const resourceMetadataUrl = `${config.api.publicUrl}${PROTECTED_RESOURCE_METADATA_PATH}${MCP_MOUNT_PATH}`;

const protectedResourceMetadata: OAuthProtectedResourceMetadata = {
  resource: mcpResourceUrl.href,
  authorization_servers: [getOAuthIssuerUrl()],
  scopes_supported: [...OAUTH_SCOPES],
  bearer_methods_supported: ["header"],
  resource_name: "RecipeSage",
};

const corsHandler = cors({
  exposedHeaders: [
    "WWW-Authenticate",
    "Mcp-Session-Id",
    "Mcp-Protocol-Version",
  ],
});

const reportError = (error: Error) => {
  Sentry.captureException(error);
};

const reportServerError = (error: Error) => {
  if (
    error instanceof ProtocolError &&
    error.code !== ProtocolErrorCode.InternalError
  ) {
    return;
  }
  reportError(error);
};

const mcpHttpHandler = toNodeHandler(
  createMcpHandler(createMcpServer, {
    onerror: reportServerError,
  }),
  {
    onerror: reportError,
  },
);

const rateLimitByUser: RequestHandler = (req, res, next) => {
  const { userId } = mcpAuthExtraSchema
    .pick({ userId: true })
    .parse(req.auth?.extra);

  consumeRateLimit("global", getMcpRateLimitKey(userId))
    .then((result) => {
      if (result.allowed) {
        next();
        return;
      }

      res.setHeader("Retry-After", result.retryAfterSeconds);
      res.status(429).send("Too many requests");
    })
    .catch(next);
};

const attachRequestInfo: RequestHandler = (req, _res, next) => {
  if (req.auth) {
    req.auth = {
      ...req.auth,
      extra: {
        ...req.auth.extra,
        ip: resolveClientIp(req),
        language: getRequestLanguage(req),
      },
    };
  }
  next();
};

const router = express.Router();

router.get(
  [
    `${PROTECTED_RESOURCE_METADATA_PATH}${MCP_MOUNT_PATH}`,
    PROTECTED_RESOURCE_METADATA_PATH,
  ],
  corsHandler,
  (_req, res) => {
    res.json(protectedResourceMetadata);
  },
);

router.all(
  MCP_MOUNT_PATH,
  corsHandler,
  requireBearerAuth({
    verifier: mcpTokenVerifier,
    expectedResource: mcpResourceUrl,
    resourceMetadataUrl,
  }),
  rateLimitByUser,
  attachRequestInfo,
  express.json({
    limit: MCP_REQUEST_BODY_LIMIT,
  }),
  (req, res, next) => {
    mcpHttpHandler(req, res, req.body).catch(next);
  },
);

export { router as mcpRouter };
