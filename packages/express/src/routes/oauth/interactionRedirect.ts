import { z } from "zod";
import { AuthenticationEnforcement } from "../../authenticationEnforcement";
import { defineHandler } from "../../defineHandler";
import {
  getAppUrl,
  getOAuthErrorPageUrl,
} from "@recipesage/util/server/general";
import { getMatchingOAuthInteraction } from "./getMatchingOAuthInteraction";

const schema = {
  params: z.object({
    uid: z.string().min(1).max(255),
  }),
};

export const interactionRedirectHandler = defineHandler(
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

    res.redirect(
      getAppUrl(
        `/oauth/authorize/${encodeURIComponent(matchingInteraction.interaction.uid)}`,
      ),
    );
  },
);
