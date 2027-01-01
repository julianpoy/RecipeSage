import { Injectable } from "@angular/core";

import { ErrorHandlers } from "../http-error-handler.service";
import {
  getKvStoreEntry,
  getLocalDb,
  KVStoreKeys,
  ObjectStoreName,
} from "../../utils/localDb";
import { filterRecipeShares } from "../../utils/sharing/filterRecipeShares";
import {
  ActionsBase,
  ExecuteQueryAsSignalOptions,
  RefreshableSignal,
  RouterInputs,
  RouterOutputs,
} from "./actions-base";

@Injectable({
  providedIn: "root",
})
export class RecipeSharesActionsService extends ActionsBase {
  getRecipeShares(
    input: RouterInputs["recipeShares"]["getRecipeShares"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipeShares"]["getRecipeShares"] | undefined> {
    return this.executeQuery(
      () => this.trpc.recipeShares.getRecipeShares.query(input),
      () => this.getLocalRecipeShares(input),
      errorHandlers,
    );
  }

  getRecipeSharesFromServer(
    input: RouterInputs["recipeShares"]["getRecipeShares"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipeShares"]["getRecipeShares"] | undefined> {
    return this.passThrough(
      () => this.trpc.recipeShares.getRecipeShares.query(input),
      errorHandlers,
    );
  }

  getRecipeSharesAsSignal(
    input: RouterInputs["recipeShares"]["getRecipeShares"],
    errorHandlers?: ErrorHandlers,
    options?: ExecuteQueryAsSignalOptions,
  ): RefreshableSignal<RouterOutputs["recipeShares"]["getRecipeShares"]> {
    return this.executeQueryAsSignal(
      () => this.trpc.recipeShares.getRecipeShares.query(input),
      () => this.getLocalRecipeShares(input),
      errorHandlers,
      options,
    );
  }

  private async getLocalRecipeShares({
    recipeId,
    labelId,
    ...filter
  }: RouterInputs["recipeShares"]["getRecipeShares"]) {
    const recipeShares = await getKvStoreEntry(KVStoreKeys.MyRecipeShares);
    if (!recipeShares) return undefined;

    const localDb = await getLocalDb();
    const recipe = recipeId
      ? await localDb.get(ObjectStoreName.Recipes, recipeId)
      : undefined;
    if (recipeId && recipe?.accessLevel !== "OWNER") return undefined;
    const label = labelId
      ? await localDb.get(ObjectStoreName.Labels, labelId)
      : undefined;
    if (labelId && !label) return undefined;

    return filterRecipeShares(recipeShares, { ...filter, recipe, label });
  }

  upsertRecipeShares(
    input: RouterInputs["recipeShares"]["upsertRecipeShares"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipeShares"]["upsertRecipeShares"] | undefined> {
    return this.executeMutation(
      () => this.trpc.recipeShares.upsertRecipeShares.mutate(input),
      () => {
        this.syncService.syncMyRecipeShares();
      },
      errorHandlers,
    );
  }

  deleteRecipeShares(
    input: RouterInputs["recipeShares"]["deleteRecipeShares"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipeShares"]["deleteRecipeShares"] | undefined> {
    return this.executeMutation(
      () => this.trpc.recipeShares.deleteRecipeShares.mutate(input),
      () => {
        this.syncService.syncMyRecipeShares();
      },
      errorHandlers,
    );
  }
}
