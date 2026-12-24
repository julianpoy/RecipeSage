import { Injectable, inject } from "@angular/core";

import type { ShareItem } from "../utils/ShareItem";
import { CollaborationsService } from "./collaborations.service";
import type { RouterOutputs } from "./server-actions/actions-base";
import { ServerActionsService } from "./server-actions.service";

export type ShareRecipient =
  RouterOutputs["recipeShares"]["getRecipeShareRecipients"][number];

@Injectable({
  providedIn: "root",
})
export class ShareRecipientsService {
  private collaborationsService = inject(CollaborationsService);
  private serverActionsService = inject(ServerActionsService);

  async getRecipients({
    type,
    id,
  }: ShareItem): Promise<ShareRecipient[] | undefined> {
    if (type === "RECIPE" || type === "LABEL") {
      return this.serverActionsService.recipeShares.getRecipeShareRecipients(
        type === "RECIPE" ? { recipeId: id } : { labelId: id },
      );
    }

    const collaborations = await this.collaborationsService.getCollaborations();
    return collaborations
      ?.find((collaboration) => collaboration.id === id)
      ?.collaboratorUsers.map((user) => ({
        user,
        canEdit: true,
        isWaiting: false,
        shares: [],
      }));
  }
}
