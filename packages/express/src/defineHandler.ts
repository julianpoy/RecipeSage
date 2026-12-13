import { Handler, NextFunction, Request, Response } from "express";
import { ZodError, ZodSchema } from "zod";
import {
  BadRequestError,
  InternalServerError,
  ServerError,
  UnauthorizedError,
} from "./errors";
import { logError } from "./logError";
import {
  validateSession,
  extendSession,
  validatePrintToken,
  RateLimitTier,
  type PrintableResource,
} from "@recipesage/util/server/general";
import { Session } from "@recipesage/prisma";
import { rateLimitHandler } from "./rateLimitHandler";
import { OpenApiRouteMeta, registerOpenApiRoute } from "./openapi/registry";
import { AuthenticationEnforcement } from "./authenticationEnforcement";

const handleServerError = (e: unknown, res: Response) => {
  if (e instanceof ServerError) {
    logError(e);

    if (process.env.NODE_ENV !== "production") {
      res.status(e.status).send(e);
    } else {
      res.status(e.status).send(e.name);
    }
  } else {
    logError(e);

    if (process.env.NODE_ENV !== "production") {
      res.status(500).send(e);
    } else {
      res.status(500).send("Internal server error");
    }
  }
};

type AuthenticatedSession = Pick<Session, "userId">;
type SessionPresent = {
  [AuthenticationEnforcement.Required]: AuthenticatedSession;
  [AuthenticationEnforcement.Optional]: AuthenticatedSession | undefined;
  [AuthenticationEnforcement.None]: undefined;
};

const getUserSessionFromToken = async (token: string | undefined) => {
  if (!token) return undefined;

  const session = await validateSession(token);
  if (session) extendSession(session);

  return session;
};
type Zodifiable<P, Q, B, R> = {
  params?: ZodSchema<P>;
  query?: ZodSchema<Q>;
  body?: ZodSchema<B>;
  response?: ZodSchema<R>;
};
interface HandlerResult {
  statusCode: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
}
export const defineHandler = <
  GParams,
  GQuery,
  GBody,
  GResponse,
  GAuthentication extends AuthenticationEnforcement,
>(
  opts: {
    schema: Zodifiable<GParams, GQuery, GBody, GResponse>;
    authentication: GAuthentication;
    rateLimit?: RateLimitTier;
    beforeHandlers?: Handler[];
    afterHandlers?: Handler[];
    openapi?: OpenApiRouteMeta;
    printableResource?: (params: GParams) => PrintableResource;
  },
  handler: (
    req: Request<GParams, GResponse, GBody, GQuery>,
    res: Response<
      GResponse,
      {
        session: SessionPresent[GAuthentication];
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        unsafeStorage: any;
      }
    >,
    next: NextFunction,
  ) => Promise<HandlerResult | void>,
) => {
  if (opts.openapi) {
    registerOpenApiRoute({
      openapi: opts.openapi,
      authentication: opts.authentication,
      schema: opts.schema,
    });
  }

  return [
    ...(opts.rateLimit ? [rateLimitHandler(opts.rateLimit)] : []),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        let params: GParams | undefined;
        try {
          params = opts.schema.params?.parse(req.params);
          opts.schema.query?.parse(req.query);
          opts.schema.body?.parse(req.body);
        } catch (e) {
          if (e instanceof ZodError) {
            throw new BadRequestError(e.message);
          }
          throw new InternalServerError("Unknown error parsing request");
        }

        let session: AuthenticatedSession | undefined;
        if (opts.authentication !== AuthenticationEnforcement.None) {
          const authorization = req.headers.authorization;
          const sessionTokenFromQuery =
            typeof req.query.token === "string" ? req.query.token : undefined;
          const printToken =
            opts.printableResource && typeof req.query.printToken === "string"
              ? req.query.printToken
              : undefined;
          const printableResource =
            printToken && opts.printableResource && params
              ? opts.printableResource(params)
              : undefined;

          if (
            opts.authentication === AuthenticationEnforcement.Required &&
            !authorization &&
            !sessionTokenFromQuery &&
            !printToken
          ) {
            throw new UnauthorizedError(
              "You must pass an authorization header",
            );
          }

          if (authorization || sessionTokenFromQuery) {
            session = await getUserSessionFromToken(
              authorization
                ? authorization.split(" ").at(1)
                : sessionTokenFromQuery,
            );
          } else if (printToken && printableResource) {
            session = await validatePrintToken(printToken, printableResource);
          }

          if (
            opts.authentication === AuthenticationEnforcement.Required &&
            !session
          ) {
            throw new UnauthorizedError("Token is not valid");
          }
        }

        res.locals.session = session;

        next();
      } catch (e) {
        handleServerError(e, res);
      }
    },
    ...(opts.beforeHandlers || []),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const result = await handler(req as any, res as any, next);

        if (result) {
          let data = result.data;
          if (opts.schema.response) {
            try {
              data = opts.schema.response.parse(result.data);
            } catch (e) {
              if (e instanceof ZodError) {
                const routeLabel = opts.openapi
                  ? `${opts.openapi.method.toUpperCase()} ${opts.openapi.path}`
                  : req.path;
                throw new InternalServerError(
                  `Response validation failed for ${routeLabel}`,
                  { cause: e },
                );
              }
              throw e;
            }
          }
          res.status(result.statusCode).send(data);
        }
      } catch (e) {
        handleServerError(e, res);
      }
    },
    ...(opts.afterHandlers || []),
  ];
};
