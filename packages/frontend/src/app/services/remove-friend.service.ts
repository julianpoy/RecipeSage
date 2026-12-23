import { Injectable, inject } from "@angular/core";
import { AlertController } from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";

@Injectable({
  providedIn: "root",
})
export class RemoveFriendService {
  private alertCtrl = inject(AlertController);
  private translate = inject(TranslateService);

  async confirmRemoveFriend(name: string): Promise<boolean> {
    const header = await this.translate
      .get("services.removeFriend.header", { name })
      .toPromise();
    const message = await this.translate
      .get("services.removeFriend.message", { name })
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const confirm = await this.translate
      .get("services.removeFriend.confirm")
      .toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: cancel,
          role: "cancel",
        },
        {
          text: confirm,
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
