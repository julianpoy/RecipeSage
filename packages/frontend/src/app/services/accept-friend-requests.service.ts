import { Injectable, inject } from "@angular/core";

import type { SharePerson } from "../utils/SharePerson";
import { ServerActionsService } from "./server-actions.service";

@Injectable({
  providedIn: "root",
})
export class AcceptFriendRequestsService {
  private serverActionsService = inject(ServerActionsService);

  async acceptRequestsFrom(people: SharePerson[]): Promise<boolean> {
    for (const { user, status } of people) {
      if (status !== "incoming") continue;

      const accepted = await this.serverActionsService.users.createFriendship({
        friendId: user.id,
      });
      if (!accepted) return false;
    }
    return true;
  }
}
