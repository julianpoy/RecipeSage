import { Injectable } from "@angular/core";

import { ErrorHandlers } from "../http-error-handler.service";
import { ActionsBase, RouterInputs, RouterOutputs } from "./actions-base";

@Injectable({
  providedIn: "root",
})
export class OAuthActionsService extends ActionsBase {
  getOAuthInteraction(
    input: RouterInputs["oauth"]["getOAuthInteraction"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["oauth"]["getOAuthInteraction"] | undefined> {
    return this.passThrough(
      () => this.trpc.oauth.getOAuthInteraction.query(input),
      errorHandlers,
    );
  }

  getOAuthConnections(
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["oauth"]["getOAuthConnections"] | undefined> {
    return this.passThrough(
      () => this.trpc.oauth.getOAuthConnections.query(),
      errorHandlers,
    );
  }

  revokeOAuthConnection(
    input: RouterInputs["oauth"]["revokeOAuthConnection"],
    errorHandlers?: ErrorHandlers,
  ): Promise<RouterOutputs["oauth"]["revokeOAuthConnection"] | undefined> {
    return this.passThrough(
      () => this.trpc.oauth.revokeOAuthConnection.mutate(input),
      errorHandlers,
    );
  }
}
