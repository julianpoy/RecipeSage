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

  getFriendSharingSummary(
    errorHandlers?: ErrorHandlers,
  ): Promise<
    RouterOutputs["recipeShares"]["getFriendSharingSummary"] | undefined
  > {
    return this.passThrough(
      () => this.trpc.recipeShares.getFriendSharingSummary.query(),
      errorHandlers,
    );
  }

  getSharedLabels(
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["recipeShares"]["getSharedLabels"] | undefined> {
    return this.passThrough(
      () => this.trpc.recipeShares.getSharedLabels.query(),
      errorHandlers,
    );
  }

  getRecipeShareRecipients(
    input: RouterInputs["recipeShares"]["getRecipeShareRecipients"],
    errorHandlers?: ErrorHandlers,
  ): Promise<
    RouterOutputs["recipeShares"]["getRecipeShareRecipients"] | undefined
  > {
    return this.passThrough(
      () => this.trpc.recipeShares.getRecipeShareRecipients.query(input),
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
