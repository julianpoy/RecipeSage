import { Injectable, inject } from "@angular/core";
import type {
  NutritionFilter,
  NutritionRange,
  RecipeSummary,
  RecipeSummaryLite,
} from "@recipesage/prisma";
import { stripNumberedRecipeTitle } from "@recipesage/util/shared";

const LOCAL_SEARCH_PAGE_SIZE = 100;

const passesNutritionRange = (
  value: number | null,
  range: NutritionRange | undefined,
): boolean => {
  if (!range) return true;
  const hasRange = range.min != null || range.max != null;
  if (!hasRange && !range.matchMissing) return true;
  if (value == null) return !!range.matchMissing;
  if (range.min != null && value < range.min) return false;
  if (range.max != null && value > range.max) return false;
  return hasRange;
};

const passesNutritionFilter = (
  recipe: RecipeSummary,
  filter: NutritionFilter | undefined,
): boolean => {
  if (!filter) return true;
  return (
    passesNutritionRange(recipe.nutritionCalories, filter.calories) &&
    passesNutritionRange(recipe.nutritionProtein, filter.protein) &&
    passesNutritionRange(recipe.nutritionTotalCarbs, filter.totalCarbs) &&
    passesNutritionRange(recipe.nutritionDietaryFiber, filter.dietaryFiber) &&
    passesNutritionRange(recipe.nutritionTotalFat, filter.totalFat) &&
    passesNutritionRange(recipe.nutritionSaturatedFat, filter.saturatedFat) &&
    passesNutritionRange(recipe.nutritionSodium, filter.sodium)
  );
};

const passesLabelFilter = (
  recipe: RecipeSummary,
  labels: string[] | undefined,
  labelIntersection: boolean | undefined,
): boolean => {
  if (!labels) return true;

  const mustBeUnlabeled = labels.includes("unlabeled");
  if (mustBeUnlabeled && recipe.recipeLabels.length) return false;

  const selectedLabelTitles = labels.filter((label) => label !== "unlabeled");
  if (!selectedLabelTitles.length) return true;

  const recipeLabelTitles = new Set(
    recipe.recipeLabels.map((recipeLabel) => recipeLabel.label.title),
  );
  if (labelIntersection) {
    return selectedLabelTitles.every((label) => recipeLabelTitles.has(label));
  }
  return selectedLabelTitles.some((label) => recipeLabelTitles.has(label));
};

import { ErrorHandlers } from "../http-error-handler.service";
import { EventName, EventService } from "../event.service";
import {
  ActionsBase,
  RefreshableSignal,
  RouterInputs,
  RouterOutputs,
} from "./actions-base";
import {
  getKvStoreEntry,
  getLocalDb,
  KVStoreKeys,
  ObjectStoreName,
} from "../../utils/localDb";
import { appIdbStorageManager } from "../../utils/appIdbStorageManager";
import { getLocalRecipesByIds } from "../../utils/getLocalRecipesByIds";

@Injectable({
  providedIn: "root",
})
export class RecipesActionsService extends ActionsBase {
  private events = inject(EventService);

  getRecipe(
    input: RouterInputs["recipes"]["getRecipe"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipes"]["getRecipe"] | undefined> {
    return this.executeQuery(
      () => this.trpc.recipes.getRecipe.query(input),
      async () => {
        const localDb = await getLocalDb();
        return localDb.get(ObjectStoreName.Recipes, input.id);
      },
      errorHandlers,
    );
  }

  getRecipeAsSignal(
    input: RouterInputs["recipes"]["getRecipe"],
    errorHandlers?: ErrorHandlers,
  ): RefreshableSignal<RouterOutputs["recipes"]["getRecipe"]> {
    return this.executeQueryAsSignal(
      () => this.trpc.recipes.getRecipe.query(input),
      async () => {
        const localDb = await getLocalDb();
        return localDb.get(ObjectStoreName.Recipes, input.id);
      },
      errorHandlers,
    );
  }

  getRecipeCount(
    input: RouterInputs["recipes"]["getRecipeCount"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipes"]["getRecipeCount"] | undefined> {
    return this.executeQuery(
      () => this.trpc.recipes.getRecipeCount.query(input),
      async () => {
        const localDb = await getLocalDb();
        const session = await appIdbStorageManager.getSession();
        if (!session) return undefined;

        const recipes = await localDb.getAll(ObjectStoreName.Recipes);
        const count = recipes.filter(
          (recipe) =>
            recipe.userId === session.userId &&
            (!input.folder || recipe.folder === input.folder),
        ).length;

        return { count };
      },
      errorHandlers,
    );
  }

  getRecipes(
    input: RouterInputs["recipes"]["getRecipes"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipes"]["getRecipes"] | undefined> {
    return this.executeQuery(
      () => this.trpc.recipes.getRecipes.query(input),
      async () => {
        const {
          userIds,
          folder,
          orderBy,
          orderDirection,
          offset,
          limit,
          recipeIds,
          labels,
          labelIntersection,
          includeAllFriends,
          ratings,
          nutritionFilter,
        } = input;

        const localDb = await getLocalDb();
        const session = await appIdbStorageManager.getSession();
        if (!session) return undefined;

        let recipes = await localDb.getAll(ObjectStoreName.Recipes);

        if (userIds) {
          if (labels?.length) return undefined;

          const friendships = await getKvStoreEntry(KVStoreKeys.MyFriends);
          if (!friendships) return undefined;
          const friendUserIds = new Set(
            friendships.friends.map((friend) => friend.id),
          );
          const allQueriedAreFriends = userIds.every((userId) =>
            friendUserIds.has(userId),
          );
          if (!allQueriedAreFriends) return undefined;
        }
        const queriedUserIdsSet = new Set(userIds || [session.userId]);

        recipes = recipes.filter((recipe) => recipe.folder === folder);

        const direction = orderDirection === "asc" ? 1 : -1;
        recipes = recipes.sort((a, b) => {
          let comparison = 0;

          if (orderBy === "title") {
            comparison = direction * a.title.localeCompare(b.title);
          } else if (orderBy === "createdAt") {
            comparison =
              direction * (a.createdAt.getTime() - b.createdAt.getTime());
          } else if (orderBy === "updatedAt") {
            comparison =
              direction * (a.updatedAt.getTime() - b.updatedAt.getTime());
          } else if (orderBy === "lastMadeAt") {
            if (!a.lastMadeAt && !b.lastMadeAt) comparison = 0;
            else if (!a.lastMadeAt) comparison = 1;
            else if (!b.lastMadeAt) comparison = -1;
            else
              comparison = direction * a.lastMadeAt.localeCompare(b.lastMadeAt);
          }

          return comparison || a.id.localeCompare(b.id);
        });

        if (recipeIds) {
          const recipeIdsSet = new Set(recipeIds);
          recipes = recipes.filter((recipe) => recipeIdsSet.has(recipe.id));
        }

        recipes = recipes.filter((recipe) =>
          passesLabelFilter(recipe, labels, labelIntersection),
        );

        if (!includeAllFriends) {
          recipes = recipes.filter((recipe) => {
            return queriedUserIdsSet.has(recipe.userId);
          });
        }

        if (ratings) {
          recipes = recipes.filter((recipe) => {
            return ratings.includes(recipe.rating || null);
          });
        }

        if (nutritionFilter) {
          recipes = recipes.filter((recipe) =>
            passesNutritionFilter(recipe, nutritionFilter),
          );
        }

        const totalCount = recipes.length;
        recipes = recipes.slice(offset, offset + limit);

        return { recipes, totalCount };
      },
      errorHandlers,
    );
  }

  getSimilarRecipes(
    input: RouterInputs["recipes"]["getSimilarRecipes"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipes"]["getSimilarRecipes"] | undefined> {
    return this.executeQuery(
      () => this.trpc.recipes.getSimilarRecipes.query(input),
      async () => {
        const { recipeIds } = input;

        const localDb = await getLocalDb();
        const session = await appIdbStorageManager.getSession();
        if (!session) return undefined;

        const originRecipeTitles = new Set<string>();
        const originRecipeIngredients = new Set<string>();
        const originRecipeInstructions = new Set<string>();
        for (const recipeId of recipeIds) {
          const recipe = await localDb.get(ObjectStoreName.Recipes, recipeId);
          if (recipe) {
            originRecipeTitles.add(stripNumberedRecipeTitle(recipe.title));
            if (recipe.ingredients.trim().length) {
              originRecipeIngredients.add(recipe.ingredients);
            }
            if (recipe.instructions.trim().length) {
              originRecipeInstructions.add(recipe.instructions);
            }
          }
        }

        const recipes = await localDb.getAll(ObjectStoreName.Recipes);

        return recipes
          .filter((recipe) => recipe.userId === session.userId)
          .filter((recipe) => {
            return (
              originRecipeTitles.has(stripNumberedRecipeTitle(recipe.title)) ||
              originRecipeIngredients.has(recipe.ingredients) ||
              originRecipeInstructions.has(recipe.instructions)
            );
          });
      },
      errorHandlers,
      {
        promptOnSlowRead: false,
      },
    );
  }

  getRecipesByIds(
    input: RouterInputs["recipes"]["getRecipesByIds"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipes"]["getRecipesByIds"] | undefined> {
    return this.executeQuery(
      () => this.trpc.recipes.getRecipesByIds.query(input),
      async () => {
        const { ids } = input;

        const localDb = await getLocalDb();
        const session = await appIdbStorageManager.getSession();
        if (!session) return undefined;

        const recipes: RecipeSummary[] = [];
        for (const id of ids) {
          const recipe = await localDb.get(ObjectStoreName.Recipes, id);
          if (recipe) recipes.push(recipe);
        }
        return recipes;
      },
      errorHandlers,
    );
  }

  getRecipesByTitle(
    input: RouterInputs["recipes"]["getRecipesByTitle"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipes"]["getRecipesByTitle"] | undefined> {
    return this.executeQuery(
      () => this.trpc.recipes.getRecipesByTitle.query(input),
      async () => {
        const { title } = input;

        const localDb = await getLocalDb();
        const session = await appIdbStorageManager.getSession();
        if (!session) return undefined;

        const recipes = await localDb.getAll(ObjectStoreName.Recipes);
        return recipes.filter((recipe) => {
          return recipe.userId === session.userId && recipe.title === title;
        });
      },
      errorHandlers,
    );
  }

  getUniqueRecipeTitle(
    input: RouterInputs["recipes"]["getUniqueRecipeTitle"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipes"]["getUniqueRecipeTitle"] | undefined> {
    return this.executeQuery(
      () => this.trpc.recipes.getUniqueRecipeTitle.query(input),
      async () => {
        const { title, ignoreIds } = input;

        const localDb = await getLocalDb();
        const session = await appIdbStorageManager.getSession();
        if (!session) return undefined;

        const recipes = await localDb.getAll(ObjectStoreName.Recipes);

        const ignoreIdsSet = new Set(ignoreIds);
        const recipeTitles = new Set(
          recipes
            .filter((recipe) => !ignoreIdsSet.has(recipe.id))
            .filter((recipe) => recipe.userId === session.userId)
            .map((recipe) => recipe.title),
        );

        const strippedRecipeTitle = stripNumberedRecipeTitle(title);
        const strippedConflict = recipeTitles.has(strippedRecipeTitle);

        let uniqueTitle: string | undefined;
        if (strippedConflict) {
          let count = 1;
          while (count < 1000) {
            uniqueTitle = `${strippedRecipeTitle} (${count})`;
            const isConflict = recipeTitles.has(uniqueTitle);
            if (!isConflict) break;
            count++;
          }
        } else {
          uniqueTitle = strippedRecipeTitle;
        }

        return uniqueTitle;
      },
      errorHandlers,
    );
  }

  searchRecipes(
    input: RouterInputs["recipes"]["searchRecipes"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipes"]["searchRecipes"] | undefined> {
    return this.executeQuery(
      () => this.trpc.recipes.searchRecipes.query(input),
      () => this.searchLocalRecipes(input),
      errorHandlers,
      {
        promptOnSlowRead: false,
      },
    );
  }

  searchRecipesLocally(
    input: RouterInputs["recipes"]["searchRecipes"],
  ): Promise<RouterOutputs["recipes"]["searchRecipes"] | undefined> {
    return this.runOfflineFallback(async () => {
      if (!(await this.hasCompletedSync())) return undefined;
      return this.searchLocalRecipes(input);
    });
  }

  private async searchLocalRecipes(
    input: RouterInputs["recipes"]["searchRecipes"],
  ): Promise<RouterOutputs["recipes"]["searchRecipes"] | undefined> {
    const {
      searchTerm,
      userIds,
      folder,
      labels,
      labelIntersection,
      includeAllFriends,
      ratings,
      nutritionFilter,
    } = input;

    const session = await appIdbStorageManager.getSession();
    if (!session) return undefined;

    if (userIds) {
      if (labels?.length) return undefined;

      const friendships = await getKvStoreEntry(KVStoreKeys.MyFriends);
      if (!friendships) return undefined;
      const friendUserIds = new Set(
        friendships.friends.map((friend) => friend.id),
      );
      const allQueriedAreFriends = userIds.every((userId) =>
        friendUserIds.has(userId),
      );
      if (!allQueriedAreFriends) return undefined;
    }
    const queriedUserIdsSet = new Set(userIds || [session.userId]);

    const passesFilters = (recipe: RecipeSummary) =>
      recipe.folder === folder &&
      (includeAllFriends || queriedUserIdsSet.has(recipe.userId)) &&
      passesLabelFilter(recipe, labels, labelIntersection) &&
      (!ratings || ratings.includes(recipe.rating || null)) &&
      passesNutritionFilter(recipe, nutritionFilter);

    const searchManager = await this.searchService.getManager();
    await searchManager.onReady();

    const findMatches = async (allowTypos: boolean) => {
      const recipeIds = searchManager
        .search(searchTerm, { allowTypos })
        .map((searchResult) => searchResult.recipeId);

      const matches: RecipeSummary[] = [];
      for (
        let offset = 0;
        offset < recipeIds.length && matches.length < LOCAL_SEARCH_PAGE_SIZE;
        offset += LOCAL_SEARCH_PAGE_SIZE
      ) {
        const recipes = await getLocalRecipesByIds(
          recipeIds.slice(offset, offset + LOCAL_SEARCH_PAGE_SIZE),
        );
        matches.push(...recipes.filter(passesFilters));
      }
      return matches;
    };

    const exactMatches = await findMatches(false);
    const matches = exactMatches.length
      ? exactMatches
      : await findMatches(true);

    if (!matches.length && !(await this.hasCompletedSync())) return undefined;

    const recipes = matches.slice(0, LOCAL_SEARCH_PAGE_SIZE);
    return { recipes, totalCount: recipes.length };
  }

  async getRecipesMissedByLocalSearch(
    input: RouterInputs["recipes"]["searchRecipes"],
    localRecipes: RecipeSummaryLite[],
    serverRecipes: RecipeSummaryLite[],
  ): Promise<RecipeSummaryLite[]> {
    const missedRecipes = await this.runOfflineFallback(async () => {
      const localRecipesById = new Map(
        localRecipes.map((recipe) => [recipe.id, recipe]),
      );
      const updatedRecipes = serverRecipes.filter((serverRecipe) => {
        const localRecipe = localRecipesById.get(serverRecipe.id);
        return !!localRecipe && localRecipe.updatedAt < serverRecipe.updatedAt;
      });
      const serverOnlyRecipes = serverRecipes.filter(
        (recipe) => !localRecipesById.has(recipe.id),
      );
      const outdatedRecipes = new Set([
        ...updatedRecipes,
        ...(await this.getOutdatedRecipes(serverOnlyRecipes)),
      ]);
      this.syncOutdatedRecipes([...outdatedRecipes]).catch((e) => {
        console.error("Failed to sync outdated recipes", e);
      });

      if (!localRecipes.length) return undefined;
      if (serverOnlyRecipes.every((recipe) => outdatedRecipes.has(recipe))) {
        return [...outdatedRecipes];
      }

      const localResult = await this.searchRecipesLocally(input);
      const localRecipeIds = new Set(
        localResult?.recipes.map((recipe) => recipe.id),
      );
      return serverRecipes.filter(
        (recipe) =>
          outdatedRecipes.has(recipe) || localRecipeIds.has(recipe.id),
      );
    });
    return missedRecipes ?? serverRecipes;
  }

  private async getOutdatedRecipes(
    serverRecipes: RecipeSummaryLite[],
  ): Promise<RecipeSummaryLite[]> {
    if (!serverRecipes.length) return [];

    const searchManager = await this.searchService.getManager();
    await searchManager.onReady();
    const indexedRecipeIds = searchManager.getKnownIndexIds();

    const localRecipes = await getLocalRecipesByIds(
      serverRecipes
        .map((recipe) => recipe.id)
        .filter((recipeId) => indexedRecipeIds.has(recipeId)),
    );
    const localRecipesById = new Map(
      localRecipes.map((recipe) => [recipe.id, recipe]),
    );
    return serverRecipes.filter((serverRecipe) => {
      const localRecipe = localRecipesById.get(serverRecipe.id);
      return !localRecipe || localRecipe.updatedAt < serverRecipe.updatedAt;
    });
  }

  private async syncOutdatedRecipes(
    outdatedRecipes: RecipeSummaryLite[],
  ): Promise<void> {
    if (!outdatedRecipes.length) return;
    if (!(await this.hasCompletedSync())) return;

    const session = await appIdbStorageManager.getSession();
    if (!session) return;

    const friendships = await getKvStoreEntry(KVStoreKeys.MyFriends);
    const syncedUserIds = new Set([
      session.userId,
      ...(friendships?.friends.map((friend) => friend.id) ?? []),
    ]);
    const recipeIds = outdatedRecipes
      .filter((recipe) => syncedUserIds.has(recipe.userId))
      .map((recipe) => recipe.id);

    if (recipeIds.length) await this.syncService.syncRecipesByIds(recipeIds);
  }

  searchRecipesByIngredients(
    input: RouterInputs["recipes"]["searchRecipesByIngredients"],
    errorHandlers?: ErrorHandlers,
  ): Promise<
    RouterOutputs["recipes"]["searchRecipesByIngredients"] | undefined
  > {
    return this.passThrough(
      () => this.trpc.recipes.searchRecipesByIngredients.query(input),
      errorHandlers,
    );
  }

  createRecipe(
    input: RouterInputs["recipes"]["createRecipe"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipes"]["createRecipe"] | undefined> {
    return this.executeMutation(
      () => this.trpc.recipes.createRecipe.mutate(input),
      (result) => {
        this.syncService.syncRecipesByIds([result.id]);
        this.events.publish(EventName.RecipeCreated);
      },
      errorHandlers,
    );
  }

  createExampleRecipes(
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipes"]["createExampleRecipes"] | undefined> {
    return this.executeMutation(
      () => this.trpc.recipes.createExampleRecipes.mutate(),
      () => {
        this.syncService.syncRecipes();
        this.events.publish(EventName.RecipeCreated);
      },
      errorHandlers,
    );
  }

  updateRecipe(
    input: RouterInputs["recipes"]["updateRecipe"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipes"]["updateRecipe"] | undefined> {
    return this.executeMutation(
      () => this.trpc.recipes.updateRecipe.mutate(input),
      (result) => {
        this.syncService.syncRecipesByIds([result.id]);
        this.events.publish(EventName.RecipeUpdated);
      },
      errorHandlers,
    );
  }

  getRecipeVersionsAsSignal(
    input: RouterInputs["recipes"]["getRecipeVersions"],
    errorHandlers?: ErrorHandlers,
  ): RefreshableSignal<RouterOutputs["recipes"]["getRecipeVersions"]> {
    return this.executeQueryAsSignal(
      () => this.trpc.recipes.getRecipeVersions.query(input),
      async () => undefined,
      errorHandlers,
    );
  }

  getRecipeVersionAsSignal(
    input: RouterInputs["recipes"]["getRecipeVersion"],
    errorHandlers?: ErrorHandlers,
  ): RefreshableSignal<RouterOutputs["recipes"]["getRecipeVersion"]> {
    return this.executeQueryAsSignal(
      () => this.trpc.recipes.getRecipeVersion.query(input),
      async () => undefined,
      errorHandlers,
    );
  }

  restoreRecipeVersion(
    input: RouterInputs["recipes"]["restoreRecipeVersion"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipes"]["restoreRecipeVersion"] | undefined> {
    return this.executeMutation(
      () => this.trpc.recipes.restoreRecipeVersion.mutate(input),
      (result) => {
        this.syncService.syncRecipesByIds([result.id]);
        this.events.publish(EventName.RecipeUpdated);
      },
      errorHandlers,
    );
  }

  deleteRecipe(
    input: RouterInputs["recipes"]["deleteRecipe"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipes"]["deleteRecipe"] | undefined> {
    return this.executeMutation(
      async () => {
        const result = await this.trpc.recipes.deleteRecipe.mutate(input);
        await this.syncService.removeLocalRecipesByIds([input.id]);
        return result;
      },
      () => {
        this.syncService.syncRecipes();
        this.events.publish(EventName.RecipeDeleted);
      },
      errorHandlers,
    );
  }

  deleteRecipesByIds(
    input: RouterInputs["recipes"]["deleteRecipesByIds"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipes"]["deleteRecipesByIds"] | undefined> {
    return this.executeMutation(
      async () => {
        const result = await this.trpc.recipes.deleteRecipesByIds.mutate(input);
        await this.syncService.removeLocalRecipesByIds(input.ids);
        return result;
      },
      () => {
        this.syncService.syncRecipes();
        this.events.publish(EventName.RecipeDeleted);
      },
      errorHandlers,
    );
  }

  deleteRecipesByLabelIds(
    input: RouterInputs["recipes"]["deleteRecipesByLabelIds"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipes"]["deleteRecipesByLabelIds"] | undefined> {
    return this.executeMutation(
      async () => {
        const result =
          await this.trpc.recipes.deleteRecipesByLabelIds.mutate(input);
        await this.syncService.removeLocalRecipes((recipe) =>
          recipe.recipeLabels.some((recipeLabel) =>
            input.labelIds.includes(recipeLabel.label.id),
          ),
        );
        return result;
      },
      () => {
        this.syncService.syncRecipes();
        this.events.publish(EventName.RecipeDeleted);
      },
      errorHandlers,
    );
  }

  deleteAllRecipes(
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipes"]["deleteAllRecipes"] | undefined> {
    return this.executeMutation(
      async () => {
        const result = await this.trpc.recipes.deleteAllRecipes.mutate();
        const session = await appIdbStorageManager.getSession();
        await this.syncService.removeLocalRecipes(
          (recipe) => recipe.userId === session?.userId,
        );
        return result;
      },
      () => {
        this.syncService.syncRecipes();
        this.events.publish(EventName.RecipeDeleted);
      },
      errorHandlers,
    );
  }
}
