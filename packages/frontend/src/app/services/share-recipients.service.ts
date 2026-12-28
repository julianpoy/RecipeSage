import { Injectable, inject } from "@angular/core";

import type { ShareItem } from "../utils/ShareItem";
import type { ShareRecipient } from "../utils/ShareRecipient";
import { CollaborationsService } from "./collaborations.service";
import type { ErrorHandlers } from "./http-error-handler.service";
import { ServerActionsService } from "./server-actions.service";

@Injectable({
  providedIn: "root",
})
export class ShareRecipientsService {
  private collaborationsService = inject(CollaborationsService);
  private serverActionsService = inject(ServerActionsService);

  async getRecipients(
    { type, id }: Pick<ShareItem, "type" | "id">,
    errorHandlers?: ErrorHandlers,
  ): Promise<ShareRecipient[] | undefined> {
    if (type === "SHOPPING_LIST" || type === "MEAL_PLAN") {
      const collaboratorUsers =
        await this.collaborationsService.getCollaboratorUsers(
          { type, id },
          errorHandlers,
        );
      return collaboratorUsers?.map((user) => ({
        user,
        canEdit: true,
        isFriendRequestAccepted: true,
        recipeShares: [],
      }));
    }

    const response =
      await this.serverActionsService.recipeShares.getRecipeShares(
        type === "RECIPE" ? { recipeId: id } : { labelId: id },
        errorHandlers,
      );
    if (!response) return undefined;

    const recipeSharesByUserId = Map.groupBy(
      response.sharedByMe,
      ({ recipientUser }) => recipientUser.id,
    );
    return [...recipeSharesByUserId.values()]
      .map((recipeShares) => ({
        user: recipeShares[0].recipientUser,
        canEdit: recipeShares.some(
          ({ accessLevel }) => accessLevel === "EDITOR",
        ),
        isFriendRequestAccepted: recipeShares[0].isFriendRequestAccepted,
        recipeShares,
      }))
      .sort((a, b) => a.user.name.localeCompare(b.user.name));
  }
}
