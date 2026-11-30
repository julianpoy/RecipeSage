import express from "express";
import { OAUTH_MOUNT_PATH } from "@recipesage/util/server/general";
import { applyOAuthIssuerOriginMiddleware } from "../oauth/applyOAuthIssuerOriginMiddleware";
import { oauthProviderHandler } from "../oauth/oauthProviderHandler";

const OAUTH_PROVIDER_DISCOVERY_PATH = "/.well-known/openid-configuration";

const router = express.Router();

router.get(
  [
    "/oauth-authorization-server",
    `/oauth-authorization-server${OAUTH_MOUNT_PATH}`,
    `/openid-configuration${OAUTH_MOUNT_PATH}`,
  ],
  (req, _res, next) => {
    req.url = OAUTH_PROVIDER_DISCOVERY_PATH;
    next();
  },
  applyOAuthIssuerOriginMiddleware,
  oauthProviderHandler,
);

export { router as oauthWellKnownRouter };
