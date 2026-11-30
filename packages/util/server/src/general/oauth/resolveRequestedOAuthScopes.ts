import {
  isOAuthScope,
  OAUTH_SCOPES,
  OAuthScope,
} from "@recipesage/util/shared";

export const resolveRequestedOAuthScopes = (
  scopeParam: unknown,
): OAuthScope[] => {
  const requestedScopes =
    typeof scopeParam === "string"
      ? scopeParam.split(" ").filter(isOAuthScope)
      : [];

  if (requestedScopes.length === 0) return [...OAUTH_SCOPES];

  return OAUTH_SCOPES.filter((scope) => requestedScopes.includes(scope));
};
