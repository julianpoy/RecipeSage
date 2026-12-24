import { Injectable, inject } from "@angular/core";
import { ModalController } from "@ionic/angular";

import { ShareRecipientsModalComponent } from "../components/share-recipients-modal/share-recipients-modal.component";
import type { ShareItem } from "../utils/ShareItem";
import { createBusyState } from "../utils/createBusyState";
import { ShareRecipientsService } from "./share-recipients.service";
import { ShareWithFriendsService } from "./share-with-friends.service";

@Injectable({
  providedIn: "root",
})
export class ManageSharingService {
  private modalCtrl = inject(ModalController);
  private shareRecipientsService = inject(ShareRecipientsService);
  private shareWithFriendsService = inject(ShareWithFriendsService);
  private showingModal = createBusyState();

  open(target: ShareItem): Promise<void> {
    return this.showingModal.run(() => this.present(target));
  }

  private async present(target: ShareItem): Promise<void> {
    const recipients = await this.shareRecipientsService.getRecipients(target);
    if (!recipients) return;
    if (!recipients.length) {
      await this.shareWithFriendsService.open({ targets: [target] });
      return;
    }

    const modal = await this.modalCtrl.create({
      component: ShareRecipientsModalComponent,
      componentProps: {
        target,
      },
    });
    await modal.present();
    await modal.onDidDismiss();
  }
}
