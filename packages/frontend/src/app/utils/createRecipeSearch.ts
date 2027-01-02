import { computed, debounced, resource, signal } from "@angular/core";
import type { RecipeSummaryLite } from "@recipesage/prisma";

import type { RouterInputs } from "../services/server-actions/actions-base";
import type { RecipesActionsService } from "../services/server-actions/recipes-actions.service";

const SERVER_SEARCH_PAUSE_MS = 300;

type RecipeSearchInput = RouterInputs["recipes"]["searchRecipes"];

const pauseBeforeServerSearch = () =>
  new Promise<void>((resolve) => setTimeout(resolve, SERVER_SEARCH_PAUSE_MS));

const mergeServerRecipes = (
  localRecipes: RecipeSummaryLite[],
  serverRecipes: RecipeSummaryLite[],
): RecipeSummaryLite[] => {
  const serverRecipesById = new Map(
    serverRecipes.map((recipe) => [recipe.id, recipe]),
  );
  const localRecipeIds = new Set(localRecipes.map((recipe) => recipe.id));

  return [
    ...localRecipes.map((recipe) => {
      const serverRecipe = serverRecipesById.get(recipe.id);
      return serverRecipe && serverRecipe.updatedAt > recipe.updatedAt
        ? serverRecipe
        : recipe;
    }),
    ...serverRecipes.filter((recipe) => !localRecipeIds.has(recipe.id)),
  ];
};

const areSameRecipes = (
  a: RecipeSummaryLite[] | undefined,
  b: RecipeSummaryLite[] | undefined,
) =>
  a === b ||
  (!!a &&
    !!b &&
    a.length === b.length &&
    a.every((recipe, index) => recipe === b[index]));

export const createRecipeSearch = (recipesActions: RecipesActionsService) => {
  const input = signal<RecipeSearchInput | undefined>(undefined);
  const isSubmitted = signal(false);

  let localResult: ReturnType<typeof recipesActions.searchRecipesLocally>;
  const localSearch = resource({
    params: () => input(),
    loader: ({ params }) => {
      localResult = recipesActions.searchRecipesLocally(params);
      return localResult;
    },
  });

  const settledSearch = debounced(
    () => ({ input: input(), isSubmitted: isSubmitted() }),
    (search) => (search.isSubmitted ? undefined : pauseBeforeServerSearch()),
  );

  const serverSearch = resource({
    params: () =>
      settledSearch.value().input === input() ? input() : undefined,
    loader: async ({ params }) => {
      const [serverResult, currentLocalResult] = await Promise.all([
        recipesActions.searchRecipes(params, {
          0: () => {},
        }),
        localResult,
      ]);
      if (!serverResult) return undefined;
      if (!currentLocalResult) return serverResult.recipes;
      return recipesActions.getRecipesMissedByLocalSearch(
        params,
        currentLocalResult.recipes,
        serverResult.recipes,
      );
    },
  });

  const localRecipes = computed(() =>
    localSearch.hasValue() ? localSearch.value().recipes : undefined,
  );
  const serverRecipes = computed(() =>
    serverSearch.hasValue() ? serverSearch.value() : undefined,
  );

  const recipes = computed(
    () => {
      if (!input() || localSearch.isLoading()) return undefined;
      return mergeServerRecipes(localRecipes() ?? [], serverRecipes() ?? []);
    },
    { equal: areSameRecipes },
  );
  const isLoading = computed(
    () => serverSearch.status() === "idle" || serverSearch.isLoading(),
  );
  const hasFailed = computed(
    () => !isLoading() && !localRecipes() && !serverRecipes(),
  );

  return {
    recipes,
    isLoading,
    hasFailed,
    search: (searchInput: RecipeSearchInput) => {
      input.set(searchInput);
      isSubmitted.set(false);
    },
    submit: () => isSubmitted.set(true),
    clear: () => input.set(undefined),
  };
};
