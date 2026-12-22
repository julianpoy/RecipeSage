import * as Sentry from "@sentry/node";

import {
  NotFoundError,
  ServerError,
  rateLimitHandler,
  typesafeExpressIndexRouter,
  generateExpressOpenApiParts,
  oauthExpressRouter,
  oauthWellKnownRouter,
} from "@recipesage/express";
import { mcpRouter } from "@recipesage/mcp";

import express from "express";
import compression from "compression";
import logger from "morgan";
import cookieParser from "cookie-parser";
import bodyParser from "body-parser";
import cors from "cors";

import {
  trpcExpressMiddleware,
  openApiDocument,
  openApiExpressMiddleware,
} from "@recipesage/trpc";

import {
  setupInvalidateStaleJobsInterval,
  setupPurgeExpiredRecipeVersionsInterval,
} from "@recipesage/util/server/db";
setupInvalidateStaleJobsInterval();
setupPurgeExpiredRecipeVersionsInterval();
import {
  metrics,
  config,
  Environment,
  MCP_MOUNT_PATH,
  OAUTH_MOUNT_PATH,
  setupPurgeStaleOAuthRecordsAndPersonalAccessTokensInterval,
  setupPurgeExpiredPrintTokensInterval,
  setupPurgeExpiredPasswordResetTokensInterval,
} from "@recipesage/util/server/general";
setupPurgeStaleOAuthRecordsAndPersonalAccessTokensInterval();
setupPurgeExpiredPrintTokensInterval();
setupPurgeExpiredPasswordResetTokensInterval();

// Routes
import index from "./routes/index.js";
import images from "./routes/images.js";

import { ErrorRequestHandler } from "express";

const app = express();

app.set("trust proxy", config.rateLimit.trustProxyHops);

app.use(compression());

if (config.environment !== Environment.Test) app.use(logger("dev"));

const getMetricsPath = (req: express.Request) => {
  if (typeof req.route?.path === "string") return req.baseUrl + req.route.path;
  if (req.baseUrl === OAUTH_MOUNT_PATH) {
    const [, firstPathSegment] = req.path.split("/");
    return `${req.baseUrl}/${firstPathSegment}`;
  }
  return req.baseUrl + req.path;
};

app.use(function (req, res, next) {
  const timer = metrics.apiRequest.startTimer();
  res.on("finish", function () {
    const time = timer();
    const path = getMetricsPath(req);

    // We don't capture 404s here because endpoint probing blows up our cardinality
    if (res.statusCode !== 404) {
      metrics.apiRequest.observe(
        {
          status_code: res.statusCode,
          method: req.method,
          path,
        },
        time,
      );
    }
  });

  next();
});

const globalRateLimitHandler = rateLimitHandler("global");

app.use([OAUTH_MOUNT_PATH, "/.well-known"], globalRateLimitHandler);
app.use("/.well-known", oauthWellKnownRouter);
app.use(OAUTH_MOUNT_PATH, oauthExpressRouter);
app.use(mcpRouter);

const defaultCorsAllowlist = [
  "https://www.recipesage.com",
  "https://recipesage.com",
  "https://beta.recipesage.com",
  "https://api.recipesage.com",
  "https://windows.recipesage.com",
  "https://android.recipesage.com",
  "https://ios.recipesage.com",
  "https://desktop-vhost.recipesage.com",
  "recipesage-app://desktop",
  "https://localhost",
  "capacitor://localhost",
  "moz-extension://*",
  "chrome-extension://*",
];

const hostMatch = (pattern: string, origin: string) => {
  if (pattern.endsWith("*")) {
    return origin.startsWith(pattern.substring(0, pattern.length - 1));
  }

  return origin === pattern;
};

const corsOptions = {
  origin: (origin, callback) => {
    if (process.env.CORS_ALLOWLIST) {
      const allowList = process.env.CORS_ALLOWLIST.split(",");
      const allowCors =
        origin && allowList.some((pattern) => hostMatch(pattern, origin));
      callback(null, allowCors);
      return;
    }

    if (config.environment === Environment.Selfhost) {
      // No default allowlist, so we do not know selfhost user's origin
      // we allow all.
      callback(null, true);
      return;
    }

    const allowCors =
      origin &&
      defaultCorsAllowlist.some((pattern) => hostMatch(pattern, origin));
    callback(null, allowCors);
  },
} satisfies cors.CorsOptions;

app.use(cors(corsOptions));
app.use(cookieParser());

const rateLimitExemptPrefixes = [
  "/metrics",
  "/stripe/webhook",
  "/iap/apple/notifications",
  "/iap/google/notifications",
  "/health",
  OAUTH_MOUNT_PATH,
  MCP_MOUNT_PATH,
  "/.well-known",
];
app.use((req, res, next) => {
  if (rateLimitExemptPrefixes.some((prefix) => req.path.startsWith(prefix))) {
    next();
    return;
  }
  globalRateLimitHandler(req, res, next);
});

const EXPRESS_VIEWS_PATH = process.env.EXPRESS_VIEWS_PATH;
if (!EXPRESS_VIEWS_PATH) throw new Error("EXPRESS_VIEWS_PATH must be provided");
app.set("views", EXPRESS_VIEWS_PATH);
app.set("view engine", "pug");

app.use(
  bodyParser.json({
    limit: "2MB",
    verify: (req, res, buf) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const url = (req as any).originalUrl;
      if (url.startsWith("/stripe/webhook")) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (req as any).rawBody = buf.toString();
      }
    },
  }),
);

app.use(bodyParser.urlencoded({ limit: "1MB", extended: false }));
app.use(cookieParser());
app.disable("x-powered-by");
app.use("/", typesafeExpressIndexRouter);
app.use("/", index);
app.use("/trpc", trpcExpressMiddleware);

const mergeOpenApiEntries = <T>(
  label: string,
  base: Record<string, T> | undefined,
  extra: Record<string, T> | undefined,
): Record<string, T> => {
  const merged: Record<string, T> = { ...base };
  for (const [key, value] of Object.entries(extra ?? {})) {
    if (
      key in merged &&
      JSON.stringify(merged[key]) !== JSON.stringify(value)
    ) {
      throw new Error(
        `OpenAPI ${label} collision: "${key}" is defined by both the tRPC and Express specs with differing definitions`,
      );
    }
    merged[key] = value;
  }
  return merged;
};

const expressOpenApiParts = generateExpressOpenApiParts();
const mergedOpenApiDocument = {
  ...openApiDocument,
  servers: [{ url: config.api.publicUrl }],
  paths: mergeOpenApiEntries(
    "path",
    openApiDocument.paths,
    expressOpenApiParts.paths,
  ),
  components: {
    ...openApiDocument.components,
    securitySchemes: mergeOpenApiEntries(
      "securityScheme",
      openApiDocument.components?.securitySchemes,
      expressOpenApiParts.securitySchemes,
    ),
    schemas: mergeOpenApiEntries(
      "schema",
      openApiDocument.components?.schemas,
      expressOpenApiParts.schemas,
    ),
  },
};
const assertUniqueOperationIds = (
  paths: typeof mergedOpenApiDocument.paths,
) => {
  const seen = new Set<string>();
  for (const pathItem of Object.values(paths)) {
    const operations = [
      pathItem.get,
      pathItem.post,
      pathItem.put,
      pathItem.patch,
      pathItem.delete,
    ];
    for (const operation of operations) {
      const operationId = operation?.operationId;
      if (!operationId) continue;
      if (seen.has(operationId)) {
        throw new Error(
          `OpenAPI operationId collision: "${operationId}" is defined by more than one operation`,
        );
      }
      seen.add(operationId);
    }
  }
};
assertUniqueOperationIds(mergedOpenApiDocument.paths);

const serveOpenApiDocument = (_req: express.Request, res: express.Response) => {
  res.json(mergedOpenApiDocument);
};
app.get("/openapi.json", serveOpenApiDocument);
app.get("/compat/openapi.json", serveOpenApiDocument);
app.use("/compat/v2", openApiExpressMiddleware);
app.use("/images", images);

// catch 404 and forward to error handler
app.use(function (req, res, next) {
  const err = new NotFoundError("Not Found");
  next(err);
});

const logError = (err: ServerError) => {
  // Do not log expected RESTful errors
  const isExpectedError = err.status < 500 || err.status > 599;
  if (isExpectedError) return;

  console.error(err);
};

const appErrorHandler: ErrorRequestHandler = function (_err, req, res, _next) {
  const err = _err as ServerError;
  if (!err.status) err.status = 500;

  // set locals, only providing error in development
  res.locals.message = err.message;

  res.locals.error = process.env.NODE_ENV === "production" ? {} : err;

  logError(err);

  // render the error page
  res.status(err.status);
  res.render("error");
};

Sentry.setupExpressErrorHandler(app);
app.use(appErrorHandler);

export { app };

export default app;
