import express from "express";
import { applyOAuthIssuerOriginMiddleware } from "./applyOAuthIssuerOriginMiddleware";
import { interactionAbortHandler } from "./interactionAbort";
import { interactionConfirmHandler } from "./interactionConfirm";
import { interactionRedirectHandler } from "./interactionRedirect";
import { oauthProviderHandler } from "./oauthProviderHandler";

const router = express.Router();

const formBodyParser = express.urlencoded({
  extended: false,
  limit: "16kb",
});

router.use(applyOAuthIssuerOriginMiddleware);
router.get("/interaction/:uid", ...interactionRedirectHandler);
router.post(
  "/interaction/:uid/confirm",
  formBodyParser,
  ...interactionConfirmHandler,
);
router.post(
  "/interaction/:uid/abort",
  formBodyParser,
  ...interactionAbortHandler,
);
router.use(oauthProviderHandler);

export { router as oauthExpressRouter };
