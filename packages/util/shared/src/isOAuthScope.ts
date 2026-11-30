import { OAUTH_SCOPES, type OAuthScope } from "./OAUTH_SCOPES";

export const isOAuthScope = (value: string): value is OAuthScope =>
  OAUTH_SCOPES.some((scope) => scope === value);
