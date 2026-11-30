export const OAUTH_SCOPES = [
  "recipes:read",
  "recipes:write",
  "mealPlans:read",
  "mealPlans:write",
  "shoppingLists:read",
  "shoppingLists:write",
  "sharing",
] as const;

export type OAuthScope = (typeof OAUTH_SCOPES)[number];
