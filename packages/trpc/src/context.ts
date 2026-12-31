import * as Sentry from "@sentry/node";
import * as trpcExpress from "@trpc/server/adapters/express";
import type { Session } from "@recipesage/prisma";
import {
  extendSession,
  getRequestLanguage,
  resolveClientIp,
  validateSession,
} from "@recipesage/util/server/general";

export type ContextSession = Pick<Session, "userId" | "token">;

export interface Context {
  session: ContextSession | null;
  language: string;
  ip: string | null;
  appVersion: string | undefined;
  rateLimitKey?: string;
}

export async function createContext({
  req,
}: trpcExpress.CreateExpressContextOptions): Promise<Context> {
  async function getSessionFromHeader() {
    if (req.headers.authorization) {
      const token = req.headers.authorization.split(" ")[1];
      if (!token) return null;

      const session = await validateSession(token);

      return session || null;
    }
    return null;
  }

  const session = await getSessionFromHeader();

  if (session) {
    Sentry.setUser({
      id: session.userId,
    });
    extendSession(session);
  }

  return {
    session,
    language: getRequestLanguage(req),
    ip: resolveClientIp(req),
    appVersion: req.get("X-RecipeSage-Version"),
  };
}
