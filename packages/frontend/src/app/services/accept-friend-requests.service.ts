import { Injectable, inject } from "@angular/core";

import type { ShareRecipientOption } from "../utils/ShareRecipientOption";
import { ServerActionsService } from "./server-actions.service";

@Injectable({
  providedIn: "root",
})
export class AcceptFriendRequestsService {
  private serverActionsService = inject(ServerActionsService);

  async acceptRequestsFrom(people: ShareRecipientOption[]): Promise<boolean> {
    for (const { user, status } of people) {
      if (status !== "requestReceived") continue;

      const accepted = await this.serverActionsService.users.createFriendship({
        friendId: user.id,
      });
      if (!accepted) return false;
    }
    return true;
  }
}
