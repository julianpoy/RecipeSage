import { router } from "../../trpc";
import { createPersonalAccessToken } from "./createPersonalAccessToken";
import { deletePersonalAccessToken } from "./deletePersonalAccessToken";
import { getPersonalAccessTokens } from "./getPersonalAccessTokens";

export const personalAccessTokensRouter = router({
  createPersonalAccessToken,
  deletePersonalAccessToken,
  getPersonalAccessTokens,
});
