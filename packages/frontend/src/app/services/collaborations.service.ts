import { Injectable, inject } from "@angular/core";

import type { Collaboration } from "../utils/Collaboration";
import type { ErrorHandlers } from "./http-error-handler.service";
import { ServerActionsService } from "./server-actions.service";

type CollaborationReference = Pick<Collaboration, "type" | "id">;

@Injectable({
  providedIn: "root",
})
export class CollaborationsService {
  private serverActionsService = inject(ServerActionsService);

  async getCollaborations(
    errorHandlers?: ErrorHandlers,
  ): Promise<Collaboration[] | undefined> {
    const [me, shoppingLists, mealPlans] = await Promise.all([
      this.serverActionsService.users.getMe(errorHandlers),
      this.serverActionsService.shoppingLists.getShoppingLists(errorHandlers),
      this.serverActionsService.mealPlans.getMealPlans(errorHandlers),
    ]);
    if (!me || !shoppingLists || !mealPlans) return undefined;

    const toCollaborations = (
      type: Collaboration["type"],
      items: typeof shoppingLists | typeof mealPlans,
    ) =>
      items
        .map(({ id, title, user, collaboratorUsers }): Collaboration => ({
          type,
          id,
          title,
          ownerUser: user,
          collaboratorUsers: collaboratorUsers.map(
            (collaboratorUser) => collaboratorUser.user,
          ),
          isMine: user.id === me.id,
        }))
        .sort((a, b) => a.title.localeCompare(b.title));

    return [
      ...toCollaborations("SHOPPING_LIST", shoppingLists),
      ...toCollaborations("MEAL_PLAN", mealPlans),
    ];
  }

  updateCollaborators(
    { type, id }: CollaborationReference,
    changes: { addUserIds?: string[]; removeUserIds?: string[] },
  ) {
    return type === "SHOPPING_LIST"
      ? this.serverActionsService.shoppingLists.updateShoppingListCollaborators(
          { id, ...changes },
        )
      : this.serverActionsService.mealPlans.updateMealPlanCollaborators({
          id,
          ...changes,
        });
  }

  leave({ type, id }: CollaborationReference) {
    return type === "SHOPPING_LIST"
      ? this.serverActionsService.shoppingLists.detachShoppingList({ id })
      : this.serverActionsService.mealPlans.detachMealPlan({ id });
  }
}
