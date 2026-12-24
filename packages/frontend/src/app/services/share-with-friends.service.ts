import { Injectable, inject } from "@angular/core";
import { ModalController } from "@ionic/angular";

import { ShareWithFriendsModalPage } from "../pages/social/share-with-friends-modal/share-with-friends-modal.page";
import type { ShareTarget } from "../utils/ShareTarget";
import { createBusyState } from "../utils/createBusyState";

interface ShareWithFriendsOptions {
  recipientUserIds?: string[];
  targets?: ShareTarget[];
}

@Injectable({
  providedIn: "root",
})
export class ShareWithFriendsService {
  private modalCtrl = inject(ModalController);
  private openingModal = createBusyState();

  async open(options: ShareWithFriendsOptions = {}): Promise<boolean> {
    return (
      (await this.openingModal.run(() => this.presentModal(options))) ?? false
    );
  }

  private async presentModal(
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
}
