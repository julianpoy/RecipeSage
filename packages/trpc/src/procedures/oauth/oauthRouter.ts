import { router } from "../../trpc";
import { getOAuthConnections } from "./getOAuthConnections";
import { getOAuthInteraction } from "./getOAuthInteraction";
import { revokeOAuthConnection } from "./revokeOAuthConnection";

export const oauthRouter = router({
  getOAuthConnections,
  getOAuthInteraction,
  revokeOAuthConnection,
});
