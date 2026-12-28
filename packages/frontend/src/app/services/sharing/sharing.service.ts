import { Injectable, inject } from "@angular/core";

import type { RecipeShareSummary } from "@recipesage/prisma";
import { UPSERT_RECIPE_SHARES_PAGINATION_LIMIT } from "@recipesage/util/shared";

import type { Collaboration } from "../../utils/sharing/Collaboration";
import type { RecipeShareTarget } from "../../utils/sharing/RecipeShareTarget";
import type { ShareItem } from "../../utils/sharing/ShareItem";
import type { ShareRecipient } from "../../utils/sharing/ShareRecipient";
import type { ShareRecipientOption } from "../../utils/sharing/ShareRecipientOption";
import { getRecipeShareTarget } from "../../utils/sharing/getRecipeShareTarget";
import { getRecipeShareTargetInput } from "../../utils/sharing/getRecipeShareTargetInput";
import type { ErrorHandlers } from "../http-error-handler.service";
import { ServerActionsService } from "../server-actions.service";

type CollaborationTypeAndId = Pick<Collaboration, "type" | "id">;

@Injectable({
  providedIn: "root",
})
export class SharingService {
  private serverActionsService = inject(ServerActionsService);

  async acceptFriendRequests(people: ShareRecipientOption[]): Promise<boolean> {
    for (const { user, status } of people) {
      if (status !== "requestReceived") continue;

      const accepted = await this.serverActionsService.users.createFriendship({
        friendId: user.id,
      });
      if (!accepted) return false;
    }
    return true;
  }

  async getRecipients(
    { type, id }: Pick<ShareItem, "type" | "id">,
    errorHandlers?: ErrorHandlers,
  ): Promise<ShareRecipient[] | undefined> {
    if (type === "SHOPPING_LIST" || type === "MEAL_PLAN") {
      const collaboratorUsers = await this.getCollaboratorUsers(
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

    const recipeSharesByUserId = new Map<string, typeof response.sharedByMe>();
    for (const recipeShare of response.sharedByMe) {
      const userId = recipeShare.recipientUser.id;
      const recipeShares = recipeSharesByUserId.get(userId) ?? [];
      recipeSharesByUserId.set(userId, [...recipeShares, recipeShare]);
    }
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

  async shareRecipes({
    recipientUserIds,
    targets,
    accessLevel,
  }: {
    recipientUserIds: string[];
    targets: RecipeShareTarget[];
    accessLevel: RecipeShareSummary["accessLevel"];
  }): Promise<boolean> {
    const { recipeShares } = this.serverActionsService;
    const response = await recipeShares.getRecipeShares({
      direction: "sharedByMe",
    });
    if (!response) return false;

    const isAlreadyEditor = (userId: string, target: RecipeShareTarget) =>
      response.sharedByMe.some((recipeShare) => {
        const existingTarget = getRecipeShareTarget(recipeShare);
        return (
          recipeShare.recipientUser.id === userId &&
          recipeShare.accessLevel === "EDITOR" &&
          existingTarget.type === target.type &&
          (existingTarget.type === "ALL_RECIPES" ||
            target.type === "ALL_RECIPES" ||
            existingTarget.id === target.id)
        );
      });
    const shares = recipientUserIds.flatMap((recipientUserId) =>
      targets
        .filter((target) => !isAlreadyEditor(recipientUserId, target))
        .map((target) => ({
          recipientUserId,
          target: getRecipeShareTargetInput(target),
          accessLevel,
        })),
    );

    while (shares.length) {
      const saved = await recipeShares.upsertRecipeShares({
        shares: shares.splice(0, UPSERT_RECIPE_SHARES_PAGINATION_LIMIT),
      });
      if (!saved) return false;
    }
    return true;
  }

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

  private async getCollaboratorUsers(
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

  leaveCollaboration({ type, id }: CollaborationTypeAndId) {
    return type === "SHOPPING_LIST"
      ? this.serverActionsService.shoppingLists.detachShoppingList({ id })
      : this.serverActionsService.mealPlans.detachMealPlan({ id });
  }
}
