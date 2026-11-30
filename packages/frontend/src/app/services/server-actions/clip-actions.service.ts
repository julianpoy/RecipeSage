import { Injectable } from "@angular/core";

import { ErrorHandlers } from "../http-error-handler.service";
import { ActionsBase, RouterInputs, RouterOutputs } from "./actions-base";

@Injectable({
  providedIn: "root",
})
export class ClipActionsService extends ActionsBase {
  getRecipeFromUrl(
    input: RouterInputs["clip"]["getRecipeFromUrl"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["clip"]["getRecipeFromUrl"] | undefined> {
    return this.passThrough(
      () => this.trpc.clip.getRecipeFromUrl.mutate(input),
      errorHandlers,
    );
  }
}
