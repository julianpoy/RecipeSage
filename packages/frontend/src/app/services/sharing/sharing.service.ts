import { Injectable, computed, inject } from "@angular/core";

import type { RecipeShareSummary, UserPublic } from "@recipesage/prisma";
import { UPSERT_RECIPE_SHARES_PAGINATION_LIMIT } from "@recipesage/util/shared";

import type { ShoppingListOrMealPlan } from "../../utils/sharing/ShoppingListOrMealPlan";
import type { ShareableRecipes } from "../../utils/sharing/ShareableRecipes";
import type { ShareableItem } from "../../utils/sharing/ShareableItem";
import type { UserWithAccess } from "../../utils/sharing/UserWithAccess";
import type { UserToShareWith } from "../../utils/sharing/UserToShareWith";
import { getShareableRecipes } from "../../utils/sharing/getShareableRecipes";
import { getRecipeShareTarget } from "../../utils/sharing/getRecipeShareTarget";
import { getUsersWithAccessFromShares } from "../../utils/sharing/getUsersWithAccessFromShares";
import { mapRefreshableSignal } from "../../utils/mapRefreshableSignal";
import type { ErrorHandlers } from "../http-error-handler.service";
import type { RefreshableSignal } from "../server-actions/actions-base";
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

  async getUsersWithAccess({
    type,
    id,
  }: {
    type: "RECIPE" | "LABEL";
    id: string;
  }): Promise<UserWithAccess[] | undefined> {
    const recipeShares =
      await this.serverActionsService.recipeShares.getRecipeShares(
        type === "RECIPE" ? { recipeId: id } : { labelId: id },
      );
    return (
      recipeShares && getUsersWithAccessFromShares(recipeShares.sharedByMe)
    );
  }

  getUsersWithAccessAsSignal(
    { type, id }: Pick<ShareableItem, "type" | "id">,
    errorHandlers?: ErrorHandlers,
  ): RefreshableSignal<UserWithAccess[]> {
    if (type === "SHOPPING_LIST" || type === "MEAL_PLAN") {
      return mapRefreshableSignal(
        this.getShoppingListOrMealPlanAsSignal({ type, id }, errorHandlers),
        ({ collaboratorUsers }) =>
          collaboratorUsers.map(({ user }) => ({
            user,
            canEdit: true,
            isFriendRequestAccepted: true,
            recipeShares: [],
          })),
      );
    }

    return mapRefreshableSignal(
      this.serverActionsService.recipeShares.getRecipeSharesAsSignal(
        type === "RECIPE" ? { recipeId: id } : { labelId: id },
        errorHandlers,
      ),
      ({ sharedByMe }) => getUsersWithAccessFromShares(sharedByMe),
    );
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

  getShoppingListsAndMealPlansAsSignal(
    errorHandlers?: ErrorHandlers,
  ): RefreshableSignal<ShoppingListOrMealPlan[]> {
    const meQuery =
      this.serverActionsService.users.getMeAsSignal(errorHandlers);
    const shoppingListsQuery =
      this.serverActionsService.shoppingLists.getShoppingListsAsSignal(
        errorHandlers,
      );
    const mealPlansQuery =
      this.serverActionsService.mealPlans.getMealPlansAsSignal(errorHandlers);
    const queries = [meQuery, shoppingListsQuery, mealPlansQuery];

    return {
      value: computed(() => {
        const me = meQuery.value();
        const shoppingLists = shoppingListsQuery.value();
        const mealPlans = mealPlansQuery.value();
        if (!me || !shoppingLists || !mealPlans) return undefined;

        const toShoppingListsOrMealPlans = (
          type: ShoppingListOrMealPlan["type"],
          items: typeof shoppingLists | typeof mealPlans,
        ) =>
          items
            .map(
              ({
                id,
                title,
                user,
                collaboratorUsers,
              }): ShoppingListOrMealPlan => ({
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
      }),
      status: computed(() => {
        const statuses = queries.map((query) => query.status());
        return (
          statuses.find((status) => status === "error") ??
          statuses.find((status) => status === "loading") ??
          "ready"
        );
      }),
      refresh: async () => {
        await Promise.all(queries.map((query) => query.refresh()));
      },
      reset: () => {
        for (const query of queries) query.reset();
      },
    };
  }

  private getShoppingListOrMealPlanAsSignal(
    { type, id }: ShoppingListOrMealPlanTypeAndId,
    errorHandlers?: ErrorHandlers,
  ): RefreshableSignal<{ collaboratorUsers: { user: UserPublic }[] }> {
    return type === "SHOPPING_LIST"
      ? this.serverActionsService.shoppingLists.getShoppingListAsSignal(
          { id },
          errorHandlers,
        )
      : this.serverActionsService.mealPlans.getMealPlanAsSignal(
          { id },
          errorHandlers,
        );
  }

  async updateCollaborators(
    { type, id }: ShoppingListOrMealPlanTypeAndId,
    {
      addUserIds = [],
      removeUserIds = [],
    }: { addUserIds?: string[]; removeUserIds?: string[] },
  ) {
    const query = this.getShoppingListOrMealPlanAsSignal({ type, id });
    await query.refresh();
    const collaboratorUsers = query.value()?.collaboratorUsers;
    if (!collaboratorUsers) return undefined;

    const collaboratorUserIds = [
      ...new Set([
        ...collaboratorUsers.map(({ user }) => user.id),
        ...addUserIds,
      ]),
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
