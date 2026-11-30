import type { NextFunction, Request, Response } from "express";
import { getOAuthProvider } from "@recipesage/util/server/general";

export const oauthProviderHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  getOAuthProvider()
    .then((provider) => provider.callback()(req, res))
    .catch(next);
};
