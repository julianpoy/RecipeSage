import { z } from "zod";
import { AuthenticationEnforcement } from "../../authenticationEnforcement";
import { defineHandler } from "../../defineHandler";
import { getOAuthErrorPageUrl } from "@recipesage/util/server/general";
import { getMatchingOAuthInteraction } from "./getMatchingOAuthInteraction";

const schema = {
  params: z.object({
    uid: z.string().min(1).max(255),
  }),
};

export const interactionAbortHandler = defineHandler(
  {
    schema,
    authentication: AuthenticationEnforcement.None,
  },
  async (req, res) => {
    res.set("cache-control", "no-store");

    const matchingInteraction = await getMatchingOAuthInteraction(req, res);
    if (!matchingInteraction) {
      res.redirect(getOAuthErrorPageUrl());
      return;
    }

    await matchingInteraction.provider.interactionFinished(
      req,
      res,
      {
        error: "access_denied",
        error_description: "End-User denied the authorization request",
      },
      {
        mergeWithLastSubmission: false,
      },
    );
  },
);
