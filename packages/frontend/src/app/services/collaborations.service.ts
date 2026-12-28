import { Injectable, inject } from "@angular/core";

import type { Collaboration } from "../utils/Collaboration";
import type { CollaborationTypeAndId } from "../utils/CollaborationTypeAndId";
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

  async getCollaboratorUsers(
    { type, id }: CollaborationTypeAndId,
    errorHandlers?: ErrorHandlers,
  ) {
    const collaboration =
      type === "SHOPPING_LIST"
        ? await this.serverActionsService.shoppingLists.getShoppingList(
            { id },
            errorHandlers,
          )
        : await this.serverActionsService.mealPlans.getMealPlan(
            { id },
            errorHandlers,
          );
    return collaboration?.collaboratorUsers.map(({ user }) => user);
  }

  async updateCollaborators(
    { type, id }: CollaborationTypeAndId,
    {
      addUserIds = [],
      removeUserIds = [],
    }: { addUserIds?: string[]; removeUserIds?: string[] },
  ) {
    const collaboratorUsers = await this.getCollaboratorUsers({ type, id });
    if (!collaboratorUsers) return undefined;

    const collaboratorUserIds = [
      ...new Set([...collaboratorUsers.map((user) => user.id), ...addUserIds]),
    ].filter((userId) => !removeUserIds.includes(userId));
    return type === "SHOPPING_LIST"
      ? this.serverActionsService.shoppingLists.updateShoppingList({
          id,
          collaboratorUserIds,
        })
      : this.serverActionsService.mealPlans.updateMealPlan({
          id,
          collaboratorUserIds,
        });
  }

  leave({ type, id }: CollaborationTypeAndId) {
    return type === "SHOPPING_LIST"
      ? this.serverActionsService.shoppingLists.detachShoppingList({ id })
      : this.serverActionsService.mealPlans.detachMealPlan({ id });
  }
}
