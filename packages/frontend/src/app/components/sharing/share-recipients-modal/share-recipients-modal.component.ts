import {
  ChangeDetectionStrategy,
  Component,
  Input,
  inject,
} from "@angular/core";
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
  ModalController,
} from "@ionic/angular";
import { addIcons } from "ionicons";
import { closeOutline } from "ionicons/icons";

import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import type { ShareItem } from "../../../utils/sharing/ShareItem";
import { ShareRecipientsComponent } from "../share-recipients/share-recipients.component";

@Component({
  standalone: true,
  selector: "share-recipients-modal",
  templateUrl: "share-recipients-modal.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    ShareRecipientsComponent,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonTitle,
    IonToolbar,
  ],
})
export class ShareRecipientsModalComponent {
  private modalCtrl = inject(ModalController);

  @Input({ required: true }) target!: ShareItem;

  constructor() {
    addIcons({ closeOutline });
  }

  close() {
    this.modalCtrl.dismiss();
  }
}
