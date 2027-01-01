import { createExpressMiddleware } from "@trpc/server/adapters/express";
import {
  generateOpenApiDocument,
  createOpenApiExpressMiddleware,
} from "trpc-to-openapi";
import { createCallerFactory, router } from "./trpc";
import { createContext } from "./context";
import { usersRouter } from "./procedures/users/usersRouter";
import { shoppingListsRouter } from "./procedures/shoppingLists/shoppingListsRouter";
import { recipesRouter } from "./procedures/recipes/recipesRouter";
import { recipeSharesRouter } from "./procedures/recipeShares/recipeSharesRouter";
import { mealPlansRouter } from "./procedures/mealPlans/mealPlansRouter";
import { labelsRouter } from "./procedures/labels/labelsRouter";
import { labelGroupsRouter } from "./procedures/labelGroups/labelGroupsRouter";
import { jobsRouter } from "./procedures/jobs/jobsRouter";
import { mlRouter } from "./procedures/ml/mlRouter";
import { assistantRouter } from "./procedures/assistant/assistantRouter";
import { paymentsRouter } from "./procedures/payments/paymentsRouter";
import { iapRouter } from "./procedures/iap/iapRouter";
import { imagesRouter } from "./procedures/images/imagesRouter";
import { clipRouter } from "./procedures/clip/clipRouter";
import { messagesRouter } from "./procedures/messages/messagesRouter";
import { discoverRouter } from "./procedures/discover/discoverRouter";
import { oauthRouter } from "./procedures/oauth/oauthRouter";
import { personalAccessTokensRouter } from "./procedures/personalAccessTokens/personalAccessTokensRouter";

export const appRouter = router({
  discover: discoverRouter,
  labelGroups: labelGroupsRouter,
  labels: labelsRouter,
  payments: paymentsRouter,
  iap: iapRouter,
  recipes: recipesRouter,
  recipeShares: recipeSharesRouter,
  mealPlans: mealPlansRouter,
  shoppingLists: shoppingListsRouter,
  assistant: assistantRouter,
  users: usersRouter,
  ml: mlRouter,
  jobs: jobsRouter,
  images: imagesRouter,
  clip: clipRouter,
  messages: messagesRouter,
  oauth: oauthRouter,
  personalAccessTokens: personalAccessTokensRouter,
});

export const createAppRouterCaller = createCallerFactory(appRouter);

export const trpcExpressMiddleware = createExpressMiddleware({
  router: appRouter,
  createContext,
});

const TRPC_OPENAPI_BASE_PATH = "/compat/v2";

const generatedOpenApiDocument = generateOpenApiDocument(appRouter, {
  title: "RecipeSage API",
  description:
    "Public REST surface generated from RecipeSage's tRPC router. Procedures are grouped by tRPC sub-router (tag).",
  version: process.env.VERSION ?? "development",
  baseUrl: TRPC_OPENAPI_BASE_PATH,
});

const basePrefixedPaths: NonNullable<typeof generatedOpenApiDocument.paths> =
  {};
for (const [path, pathItem] of Object.entries(
  generatedOpenApiDocument.paths || {},
)) {
  basePrefixedPaths[`${TRPC_OPENAPI_BASE_PATH}${path}`] = pathItem;
}
generatedOpenApiDocument.paths = basePrefixedPaths;
delete generatedOpenApiDocument.servers;

for (const pathItem of Object.values(generatedOpenApiDocument.paths || {})) {
  const operations = [
    pathItem.get,
    pathItem.post,
    pathItem.put,
    pathItem.patch,
    pathItem.delete,
  ];

  for (const operation of operations) {
    if (operation && !operation.security) {
      operation.security = [];
    }
  }
}

export const openApiDocument = generatedOpenApiDocument;

export const openApiExpressMiddleware = createOpenApiExpressMiddleware({
  router: appRouter,
  createContext,
});

export type AppRouter = typeof appRouter;
