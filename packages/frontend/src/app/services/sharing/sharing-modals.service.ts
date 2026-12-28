import { Injectable, inject } from "@angular/core";
import { ModalController } from "@ionic/angular";
import type { RecipeShareSummary, UserPublic } from "@recipesage/prisma";

import { ShareAccessModalComponent } from "../../components/sharing/share-access-modal/share-access-modal.component";
import { ShareWithFriendsModalPage } from "../../pages/social/share-with-friends-modal/share-with-friends-modal.page";
import { createBusyState } from "../../utils/createBusyState";
import type { CollaborationReference } from "../../utils/sharing/CollaborationReference";
import type { RecipeShareTarget } from "../../utils/sharing/RecipeShareTarget";
import type { ShareTarget } from "../../utils/sharing/ShareTarget";

interface ShareWithFriendsOptions {
  recipientUserIds?: string[];
  targets?: ShareTarget[];
}

interface ShareAccessOptions {
  user: UserPublic;
  recipeShares?: RecipeShareSummary[];
  collaboration?: CollaborationReference;
  viewedTarget?: RecipeShareTarget;
  canOpenPerson?: boolean;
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
        initialRecipientUserIds: options.recipientUserIds ?? [],
        initialTargets: options.targets ?? [],
      },
    });
    await modal.present();

    const { data } = await modal.onDidDismiss<{ isShared: boolean }>();
    return !!data?.isShared;
  }

  async openShareAccess({
    user,
    recipeShares = [],
    collaboration,
    viewedTarget,
    canOpenPerson = false,
  }: ShareAccessOptions): Promise<{ shouldOpenPerson: boolean }> {
    const modal = await this.modalCtrl.create({
      component: ShareAccessModalComponent,
      componentProps: {
        user,
        initialRecipeShares: recipeShares,
        collaboration,
        viewedTarget,
        canOpenPerson,
      },
    });
    await modal.present();

    const { data } = await modal.onDidDismiss<{ shouldOpenPerson: boolean }>();
    return { shouldOpenPerson: !!data?.shouldOpenPerson };
  }
}
