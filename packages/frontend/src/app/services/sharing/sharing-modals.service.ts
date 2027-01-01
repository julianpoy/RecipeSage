import { Injectable, inject } from "@angular/core";
import { ModalController } from "@ionic/angular";
import type { RecipeShareSummary, UserPublic } from "@recipesage/prisma";

import { ChangeUserAccessModalComponent } from "../../components/sharing/change-user-access-modal/change-user-access-modal.component";
import { ShareWithFriendsModalPage } from "../../pages/social/share-with-friends-modal/share-with-friends-modal.page";
import { createBusyState } from "../../utils/createBusyState";
import type { ShoppingListOrMealPlanReference } from "../../utils/sharing/ShoppingListOrMealPlanReference";
import type { ShareableRecipes } from "../../utils/sharing/ShareableRecipes";
import type { ShareableContent } from "../../utils/sharing/ShareableContent";

interface ShareWithFriendsOptions {
  userIdsToShareWith?: string[];
  content?: ShareableContent[];
}

interface ChangeUserAccessOptions {
  user: UserPublic;
  recipeShares?: RecipeShareSummary[];
  listOrPlan?: ShoppingListOrMealPlanReference;
  openedFromItem?: ShareableRecipes;
  canOpenProfile?: boolean;
}

@Injectable({
  providedIn: "root",
})
export class SharingModalsService {
  private modalCtrl = inject(ModalController);
  private showingModal = createBusyState();

  async openShareWithFriends(
    options: ShareWithFriendsOptions = {},
  ): Promise<boolean> {
    return (
      (await this.showingModal.run(() =>
        this.presentShareWithFriends(options),
      )) ?? false
    );
  }

  private async presentShareWithFriends(
    options: ShareWithFriendsOptions,
  ): Promise<boolean> {
    const modal = await this.modalCtrl.create({
      component: ShareWithFriendsModalPage,
      componentProps: {
        initialUserIds: options.userIdsToShareWith ?? [],
        initialContent: options.content ?? [],
      },
    });
    await modal.present();

    const { data } = await modal.onDidDismiss<{ isShared: boolean }>();
    return !!data?.isShared;
  }

  async openChangeUserAccess({
    user,
    recipeShares = [],
    listOrPlan,
    openedFromItem,
    canOpenProfile = false,
  }: ChangeUserAccessOptions): Promise<{ shouldOpenProfile: boolean }> {
    const modal = await this.modalCtrl.create({
      component: ChangeUserAccessModalComponent,
      componentProps: {
        user,
        initialRecipeShares: recipeShares,
        listOrPlan,
        openedFromItem,
        canOpenProfile,
      },
    });
    await modal.present();

    const { data } = await modal.onDidDismiss<{ shouldOpenProfile: boolean }>();
    return { shouldOpenProfile: !!data?.shouldOpenProfile };
  }
}
