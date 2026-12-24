import { Injectable, inject } from "@angular/core";
import { AlertController } from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";

@Injectable({
  providedIn: "root",
})
export class RemoveFriendService {
  private alertCtrl = inject(AlertController);
  private translate = inject(TranslateService);

  async confirmRemoveFriend(
    name: string,
    shared: { hasRecipes: boolean; hasCollaborations: boolean },
  ): Promise<boolean> {
    const header = await this.translate
      .get("services.removeFriend.header", { name })
      .toPromise();
    const messageKey = this.getMessageKey(shared);
    const message = messageKey
      ? await this.translate.get(messageKey, { name }).toPromise()
      : undefined;
    const confirm = await this.translate
      .get("services.removeFriend.confirm")
      .toPromise();
    return this.presentConfirmAlert(header, message, confirm);
  }

  private getMessageKey({
    hasRecipes,
    hasCollaborations,
  }: {
    hasRecipes: boolean;
    hasCollaborations: boolean;
  }) {
    if (hasRecipes && hasCollaborations) {
      return "services.removeFriend.sharingEverythingMessage";
    }
    if (hasRecipes) return "services.removeFriend.sharingMessage";
    if (hasCollaborations) {
      return "services.removeFriend.sharingCollaborationsMessage";
    }
    return undefined;
  }

  async confirmCancelRequest(name: string): Promise<boolean> {
    return this.presentConfirmAlert(
      await this.translate
        .get("services.removeFriend.cancelRequest.header")
        .toPromise(),
      await this.translate
        .get("services.removeFriend.cancelRequest.message", { name })
        .toPromise(),
      await this.translate
        .get("services.removeFriend.cancelRequest.confirm")
        .toPromise(),
      await this.translate
        .get("services.removeFriend.cancelRequest.keep")
        .toPromise(),
    );
  }

  private async presentConfirmAlert(
    header: string,
    message: string | undefined,
    confirmButtonText: string,
    cancelButtonText?: string,
  ): Promise<boolean> {
    const cancel = await this.translate.get("generic.cancel").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: cancelButtonText ?? cancel,
          role: "cancel",
        },
        {
          text: confirmButtonText,
          role: "destructive",
          cssClass: "alertDanger",
        },
      ],
    });
    await alert.present();

    const { role } = await alert.onDidDismiss();
    return role === "destructive";
  }
}
