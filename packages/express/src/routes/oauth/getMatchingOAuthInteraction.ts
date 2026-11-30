import type { Request, Response } from "express";
import { errors } from "oidc-provider";
import { getOAuthProvider } from "@recipesage/util/server/general";

export const getMatchingOAuthInteraction = async (
  req: Request<{ uid: string }, unknown, unknown, unknown>,
  res: Response,
) => {
  const provider = await getOAuthProvider();

  let interaction;
  try {
    interaction = await provider.interactionDetails(req, res);
  } catch (e) {
    if (e instanceof errors.SessionNotFound) return undefined;
    throw e;
  }

  if (interaction.uid !== req.params.uid) return undefined;

  return { provider, interaction };
};
