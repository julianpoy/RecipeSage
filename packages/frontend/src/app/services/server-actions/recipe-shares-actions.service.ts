import { Injectable } from "@angular/core";

import { ErrorHandlers } from "../http-error-handler.service";
import { ActionsBase, RouterInputs, RouterOutputs } from "./actions-base";

@Injectable({
  providedIn: "root",
})
export class RecipeSharesActionsService extends ActionsBase {
  getRecipeShares(
    input: RouterInputs["recipeShares"]["getRecipeShares"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipeShares"]["getRecipeShares"] | undefined> {
    return this.passThrough(
      () => this.trpc.recipeShares.getRecipeShares.query(input),
      errorHandlers,
    );
  }

  upsertRecipeShares(
    input: RouterInputs["recipeShares"]["upsertRecipeShares"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipeShares"]["upsertRecipeShares"] | undefined> {
    return this.passThrough(
      () => this.trpc.recipeShares.upsertRecipeShares.mutate(input),
      errorHandlers,
    );
  }

  deleteRecipeShares(
    input: RouterInputs["recipeShares"]["deleteRecipeShares"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipeShares"]["deleteRecipeShares"] | undefined> {
    return this.passThrough(
      () => this.trpc.recipeShares.deleteRecipeShares.mutate(input),
      errorHandlers,
    );
  }
}
