import type { OAuthScope } from "@recipesage/util/shared";

export const OAUTH_SCOPE_I18N: Record<OAuthScope, string> = {
  "recipes:read": "oauthScopes.recipesRead",
  "recipes:write": "oauthScopes.recipesWrite",
  "mealPlans:read": "oauthScopes.mealPlansRead",
  "mealPlans:write": "oauthScopes.mealPlansWrite",
  "shoppingLists:read": "oauthScopes.shoppingListsRead",
  "shoppingLists:write": "oauthScopes.shoppingListsWrite",
  sharing: "oauthScopes.sharing",
};
