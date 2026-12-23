import { Injectable } from "@angular/core";

import { ErrorHandlers } from "../http-error-handler.service";
import { ActionsBase, RouterInputs, RouterOutputs } from "./actions-base";

@Injectable({
  providedIn: "root",
})
export class RecipeSharesActionsService extends ActionsBase {
  getRecipeShares(
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipeShares"]["getRecipeShares"] | undefined> {
    return this.passThrough(
      () => this.trpc.recipeShares.getRecipeShares.query(),
      errorHandlers,
    );
  }

  saveRecipeShares(
    input: RouterInputs["recipeShares"]["saveRecipeShares"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipeShares"]["saveRecipeShares"] | undefined> {
    return this.passThrough(
      () => this.trpc.recipeShares.saveRecipeShares.mutate(input),
      errorHandlers,
    );
  }

  deleteRecipeShare(
    input: RouterInputs["recipeShares"]["deleteRecipeShare"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipeShares"]["deleteRecipeShare"] | undefined> {
    return this.executeMutation(
      () => this.trpc.recipeShares.deleteRecipeShare.mutate(input),
      () => {
        this.syncService.syncRecipes();
      },
      errorHandlers,
    );
  }
}
