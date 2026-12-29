import {
  Component,
  Input,
  type OnInit,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import {
  AlertController,
  ModalController,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonIcon,
  IonContent,
  IonSpinner,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import { addIcons } from "ionicons";
import { closeOutline } from "ionicons/icons";

import { SHARED_UI_IMPORTS } from "../../../../providers/shared-ui.provider";
import { TextInputComponent } from "../../../../components/forms/text-input/text-input.component";
import { ServerActionsService } from "../../../../services/server-actions.service";
import { createBusyState } from "../../../../utils/createBusyState";

@Component({
  standalone: true,
  selector: "page-change-name-modal",
  templateUrl: "change-name-modal.page.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    TextInputComponent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    IonSpinner,
  ],
})
export class ChangeNameModalPage implements OnInit {
  private translate = inject(TranslateService);
  private alertCtrl = inject(AlertController);
  private modalCtrl = inject(ModalController);
  private serverActionsService = inject(ServerActionsService);

  @Input({ required: true }) currentName!: string;

  name = "";
  saving = createBusyState();

  constructor() {
    addIcons({ closeOutline });
  }

  ngOnInit() {
    this.name = this.currentName;
  }

  cancel() {
    this.modalCtrl.dismiss();
  }

  private async presentNameRequired() {
    const header = await this.translate.get("generic.error").toPromise();
    const message = await this.translate
      .get("pages.account.nameRequired")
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

  async save() {
    const name = this.name.trim();

    if (!name) {
      await this.presentNameRequired();
      return;
    }

    const response = await this.saving.run(() =>
      this.serverActionsService.users.updateUser({
        name,
      }),
    );
    if (!response) return;

    this.modalCtrl.dismiss({ saved: true });
  }
}
