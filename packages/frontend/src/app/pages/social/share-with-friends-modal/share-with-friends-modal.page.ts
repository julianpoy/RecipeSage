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
  IonNote,
  IonTitle,
  IonToolbar,
  ModalController,
} from "@ionic/angular";
import { addIcons } from "ionicons";
import { closeOutline } from "ionicons/icons";

import { ShareWithFriendsComponent } from "../../../components/share-with-friends/share-with-friends.component";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import type { RouterInputs } from "../../../services/server-actions/actions-base";

@Component({
  standalone: true,
  selector: "page-share-with-friends-modal",
  templateUrl: "share-with-friends-modal.page.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    ShareWithFriendsComponent,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonNote,
    IonTitle,
    IonToolbar,
  ],
})
export class ShareWithFriendsModalPage {
  private modalCtrl = inject(ModalController);

  @Input({
    required: true,
  })
  target!: RouterInputs["recipeShares"]["saveRecipeShares"]["target"];
  @Input() title = "";

  constructor() {
    addIcons({ closeOutline });
  }

  close() {
    this.modalCtrl.dismiss();
  }
}
