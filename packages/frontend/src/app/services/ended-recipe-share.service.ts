import { Injectable, inject } from "@angular/core";
import { AlertController } from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";

@Injectable({
  providedIn: "root",
})
export class EndedRecipeShareService {
  private alertCtrl = inject(AlertController);
  private translate = inject(TranslateService);

  async presentAlert(ownerName: string) {
    const message = await this.translate
      .get("services.endedRecipeShare.message", { name: ownerName })
      .toPromise();
    const okay = await this.translate.get("generic.okay").toPromise();

    const alert = await this.alertCtrl.create({
      message,
      buttons: [{ text: okay, role: "cancel" }],
    });
    await alert.present();
  }

  async presentAlertWithCopyOption(
    ownerName: string,
  ): Promise<{ shouldSaveCopy: boolean }> {
    const message = await this.translate
      .get("services.endedRecipeShare.messageWithUnsavedChanges", {
        name: ownerName,
      })
      .toPromise();
    const discard = await this.translate
      .get("services.endedRecipeShare.discardChanges")
      .toPromise();
    const saveAsCopy = await this.translate
      .get("pages.editRecipe.saveAsCopy")
      .toPromise();

    const alert = await this.alertCtrl.create({
      message,
      backdropDismiss: false,
      buttons: [
        { text: discard, role: "cancel" },
        { text: saveAsCopy, role: "copy" },
      ],
    });
    await alert.present();

    const { role } = await alert.onDidDismiss();
    return { shouldSaveCopy: role === "copy" };
  }
}
