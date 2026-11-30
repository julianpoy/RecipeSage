import { randomBytes } from "node:crypto";
import { hashPersonalAccessToken } from "./hashPersonalAccessToken";
import { PERSONAL_ACCESS_TOKEN_PREFIX } from "./PERSONAL_ACCESS_TOKEN_PREFIX";

export const generatePersonalAccessToken = () => {
  const token = `${PERSONAL_ACCESS_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;

  return {
    token,
    tokenHash: hashPersonalAccessToken(token),
  };
};
