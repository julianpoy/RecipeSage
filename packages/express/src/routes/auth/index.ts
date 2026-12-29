import express from "express";
import { redirectGoogleInitiateHandler } from "./redirectGoogleInitiate";
import { redirectGoogleCallbackHandler } from "./redirectGoogleCallback";
import { redirectAppleInitiateHandler } from "./redirectAppleInitiate";
import { redirectAppleCallbackHandler } from "./redirectAppleCallback";

const router = express.Router();

router.get("/redirect-google", ...redirectGoogleInitiateHandler);
router.get("/redirect-google/callback", ...redirectGoogleCallbackHandler);

router.get("/redirect-apple", ...redirectAppleInitiateHandler);
router.post("/redirect-apple/callback", ...redirectAppleCallbackHandler);

export { router as authRouter };
