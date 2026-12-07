import { Component, inject, ChangeDetectionStrategy } from "@angular/core";

import { RouteMap, UtilService } from "../../../services/util.service";
import { ImportService } from "../../../services/import.service";
import { AlertController, NavController } from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { TextInputComponent } from "../../../components/forms/text-input/text-input.component";
import { createBusyState } from "../../../utils/createBusyState";
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonBackButton,
  IonTitle,
  IonContent,
  IonItem,
  IonLabel,
  IonList,
  IonItemGroup,
  IonButton,
  IonSpinner,
} from "@ionic/angular";

@Component({
  standalone: true,
  selector: "page-import-pepperplate",
  templateUrl: "import-pepperplate.page.html",
  styleUrls: ["import-pepperplate.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    TextInputComponent,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonTitle,
    IonContent,
    IonItem,
    IonLabel,
    IonList,
    IonItemGroup,
    IonButton,
    IonSpinner,
  ],
})
export class ImportPepperplatePage {
  private importService = inject(ImportService);
  private utilService = inject(UtilService);
  private alertCtrl = inject(AlertController);
  private translate = inject(TranslateService);
  private navCtrl = inject(NavController);

  defaultBackHref: string = RouteMap.ImportPage.getPath();

  username: string = "";
  password: string = "";
  submitting = createBusyState();

  async alertIncorrectCredentials() {
    const header = await this.translate
      .get("pages.importPepperplate.incorrectCredentials.header")
      .toPromise();
    const message = await this.translate
      .get("pages.importPepperplate.incorrectCredentials.message")
      .toPromise();
    const okay = await this.translate.get("generic.okay").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: okay,
        },
      ],
    });

    await alert.present();
  }

  async submit() {
    const response = await this.submitting.run(() =>
      this.importService.importPepperplate(
        {
          username: this.username,
          password: this.password,
        },
        {
          406: () => this.alertIncorrectCredentials(),
        },
      ),
    );

    if (!response?.success) return;

    const header = await this.translate
      .get("pages.import.jobCreated.header")
      .toPromise();
    const message = await this.translate
      .get("pages.import.jobCreated.message")
      .toPromise();
    const okay = await this.translate.get("generic.okay").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: okay,
        },
      ],
    });

    await this.navCtrl.navigateForward(RouteMap.ImportPage.getPath(), {
      replaceUrl: true,
    });

    await alert.present();
  }
}
