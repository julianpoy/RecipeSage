import { Injectable } from "@angular/core";

import { ErrorHandlers } from "../http-error-handler.service";
import { ActionsBase, RouterInputs, RouterOutputs } from "./actions-base";

@Injectable({
  providedIn: "root",
})
export class PersonalAccessTokensActionsService extends ActionsBase {
  getPersonalAccessTokens(
    errorHandlers?: ErrorHandlers,
  ): Promise<
    RouterOutputs["personalAccessTokens"]["getPersonalAccessTokens"] | undefined
  > {
    return this.passThrough(
      () => this.trpc.personalAccessTokens.getPersonalAccessTokens.query(),
      errorHandlers,
    );
  }

  createPersonalAccessToken(
    input: RouterInputs["personalAccessTokens"]["createPersonalAccessToken"],
    errorHandlers?: ErrorHandlers,
  ): Promise<
    | RouterOutputs["personalAccessTokens"]["createPersonalAccessToken"]
    | undefined
  > {
    return this.passThrough(
      () =>
        this.trpc.personalAccessTokens.createPersonalAccessToken.mutate(input),
      errorHandlers,
    );
  }

  deletePersonalAccessToken(
    input: RouterInputs["personalAccessTokens"]["deletePersonalAccessToken"],
    errorHandlers?: ErrorHandlers,
  ): Promise<
    | RouterOutputs["personalAccessTokens"]["deletePersonalAccessToken"]
    | undefined
  > {
    return this.passThrough(
      () =>
        this.trpc.personalAccessTokens.deletePersonalAccessToken.mutate(input),
      errorHandlers,
    );
  }
}
