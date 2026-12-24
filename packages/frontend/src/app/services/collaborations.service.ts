import { Injectable, inject } from "@angular/core";

import type { Collaboration } from "../utils/Collaboration";
import type { CollaborationReference } from "../utils/CollaborationReference";
import type { ErrorHandlers } from "./http-error-handler.service";
import { ServerActionsService } from "./server-actions.service";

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

  async getCollaboratorUsers({
    type,
    id,
  }: Pick<CollaborationReference, "type" | "id">) {
    const collaboration =
      type === "SHOPPING_LIST"
        ? await this.serverActionsService.shoppingLists.getShoppingList({ id })
        : await this.serverActionsService.mealPlans.getMealPlan({ id });
    return collaboration?.collaboratorUsers.map(({ user }) => user);
  }

  updateCollaborators(
    { type, id }: Pick<CollaborationReference, "type" | "id">,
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

  leave({ type, id }: Pick<CollaborationReference, "type" | "id">) {
    return type === "SHOPPING_LIST"
      ? this.serverActionsService.shoppingLists.detachShoppingList({ id })
      : this.serverActionsService.mealPlans.detachMealPlan({ id });
  }
}
