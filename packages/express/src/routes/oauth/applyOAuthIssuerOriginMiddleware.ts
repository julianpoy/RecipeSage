import type { NextFunction, Request, Response } from "express";
import { getOAuthIssuerUrl } from "@recipesage/util/server/general";

export const applyOAuthIssuerOriginMiddleware = (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  const issuerUrl = new URL(getOAuthIssuerUrl());

  req.headers["x-forwarded-host"] = issuerUrl.host;
  req.headers["x-forwarded-proto"] = issuerUrl.protocol.replace(/:$/, "");
  req.originalUrl = `${issuerUrl.pathname}${req.url}`;

  next();
};
