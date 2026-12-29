import { Injectable, inject } from "@angular/core";

import type { RecipeShareSummary } from "@recipesage/prisma";
import { UPSERT_RECIPE_SHARES_PAGINATION_LIMIT } from "@recipesage/util/shared";

import type { ShoppingListOrMealPlan } from "../../utils/sharing/ShoppingListOrMealPlan";
import type { ShareableRecipes } from "../../utils/sharing/ShareableRecipes";
import type { ShareableItem } from "../../utils/sharing/ShareableItem";
import type { UserWithAccess } from "../../utils/sharing/UserWithAccess";
import type { UserToShareWith } from "../../utils/sharing/UserToShareWith";
import { getShareableRecipes } from "../../utils/sharing/getShareableRecipes";
import { getRecipeShareTarget } from "../../utils/sharing/getRecipeShareTarget";
import type { ErrorHandlers } from "../http-error-handler.service";
import { ServerActionsService } from "../server-actions.service";

type ShoppingListOrMealPlanTypeAndId = Pick<
  ShoppingListOrMealPlan,
  "type" | "id"
>;

@Injectable({
  providedIn: "root",
})
export class SharingService {
  private serverActionsService = inject(ServerActionsService);

  async acceptFriendRequests(
    usersToShareWith: UserToShareWith[],
  ): Promise<boolean> {
    for (const { user, status } of usersToShareWith) {
      if (status !== "requestReceived") continue;

      const accepted = await this.serverActionsService.users.createFriendship({
        friendId: user.id,
      });
      if (!accepted) return false;
    }
    return true;
  }

  async getUsersWithAccess(
    { type, id }: Pick<ShareableItem, "type" | "id">,
    errorHandlers?: ErrorHandlers,
  ): Promise<UserWithAccess[] | undefined> {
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
    userIdsToShareWith,
    shareableRecipes,
    accessLevel,
  }: {
    userIdsToShareWith: string[];
    shareableRecipes: ShareableRecipes[];
    accessLevel: RecipeShareSummary["accessLevel"];
  }): Promise<boolean> {
    const { recipeShares } = this.serverActionsService;
    const response = await recipeShares.getRecipeShares({
      direction: "sharedByMe",
    });
    if (!response) return false;

    const isAlreadyEditor = (userId: string, recipes: ShareableRecipes) =>
      response.sharedByMe.some((recipeShare) => {
        const alreadyShared = getShareableRecipes(recipeShare);
        return (
          recipeShare.recipientUser.id === userId &&
          recipeShare.accessLevel === "EDITOR" &&
          alreadyShared.type === recipes.type &&
          (alreadyShared.type === "ALL_RECIPES" ||
            recipes.type === "ALL_RECIPES" ||
            alreadyShared.id === recipes.id)
        );
      });
    const shares = userIdsToShareWith.flatMap((recipientUserId) =>
      shareableRecipes
        .filter((recipes) => !isAlreadyEditor(recipientUserId, recipes))
        .map((recipes) => ({
          recipientUserId,
          target: getRecipeShareTarget(recipes),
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

  async getShoppingListsAndMealPlans(
    errorHandlers?: ErrorHandlers,
  ): Promise<ShoppingListOrMealPlan[] | undefined> {
    const [me, shoppingLists, mealPlans] = await Promise.all([
      this.serverActionsService.users.getMe(errorHandlers),
      this.serverActionsService.shoppingLists.getShoppingLists(errorHandlers),
      this.serverActionsService.mealPlans.getMealPlans(errorHandlers),
    ]);
    if (!me || !shoppingLists || !mealPlans) return undefined;

    const toShoppingListsOrMealPlans = (
      type: ShoppingListOrMealPlan["type"],
      items: typeof shoppingLists | typeof mealPlans,
    ) =>
      items
        .map(
          ({ id, title, user, collaboratorUsers }): ShoppingListOrMealPlan => ({
            type,
            id,
            title,
            ownerUser: user,
            collaboratorUsers: collaboratorUsers.map(
              (collaboratorUser) => collaboratorUser.user,
            ),
            isMine: user.id === me.id,
          }),
        )
        .sort((a, b) => a.title.localeCompare(b.title));

    return [
      ...toShoppingListsOrMealPlans("SHOPPING_LIST", shoppingLists),
      ...toShoppingListsOrMealPlans("MEAL_PLAN", mealPlans),
    ];
  }

  private async getCollaboratorUsers(
    { type, id }: ShoppingListOrMealPlanTypeAndId,
    errorHandlers?: ErrorHandlers,
  ) {
    const listOrPlan =
      type === "SHOPPING_LIST"
        ? await this.serverActionsService.shoppingLists.getShoppingList(
            { id },
            errorHandlers,
          )
        : await this.serverActionsService.mealPlans.getMealPlan(
            { id },
            errorHandlers,
          );
    return listOrPlan?.collaboratorUsers.map(({ user }) => user);
  }

  async updateCollaborators(
    { type, id }: ShoppingListOrMealPlanTypeAndId,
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

  leaveShoppingListOrMealPlan({ type, id }: ShoppingListOrMealPlanTypeAndId) {
    return type === "SHOPPING_LIST"
      ? this.serverActionsService.shoppingLists.detachShoppingList({ id })
      : this.serverActionsService.mealPlans.detachMealPlan({ id });
  }
}
