import express from "express";
import { authRouter } from "./auth";
import { clipRouter } from "./clip";
import { healthRouter } from "./health";
import { imageRouter } from "./image";
import { importRouter } from "./import";
import { mealPlansRouter } from "./mealPlans";
import { metricsRouter } from "./metrics";
import { recipesRouter } from "./recipes";
import { wsRouter } from "./ws";
import { stripeRouter } from "./stripe";
import { iapRouter } from "./iap";
import { printRouter } from "./print";
import { shareRouter } from "./share";
import { mlRouter } from "./ml";

const router = express.Router();

router.use("/", healthRouter);
router.use("/auth", authRouter);
router.use("/clip", clipRouter);
router.use("/images", imageRouter);
router.use("/import", importRouter);
router.use("/mealplans", mealPlansRouter);
router.use("/metrics", metricsRouter);
router.use("/recipes", recipesRouter);
router.use("/stripe", stripeRouter);
router.use("/iap", iapRouter);
router.use("/print", printRouter);
router.use("/share", shareRouter);
router.use("/ws", wsRouter);
router.use("/ml", mlRouter);

export { router as typesafeExpressIndexRouter };
export { oauthExpressRouter } from "./oauth";
export { oauthWellKnownRouter } from "./oauthWellKnown";
