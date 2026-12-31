import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import {
  IonButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonLabel,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ModalController,
} from "@ionic/angular";
import { addIcons } from "ionicons";
import {
  closeOutline,
  personAddOutline,
  personOutline,
  searchOutline,
} from "ionicons/icons";

import { InfoBlockComponent } from "../../../components/info-block/info-block.component";
import { TextInputComponent } from "../../../components/forms/text-input/text-input.component";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { ServerActionsService } from "../../../services/server-actions.service";
import { createBusyState } from "../../../utils/createBusyState";

@Component({
  standalone: true,
  selector: "page-add-friend-modal",
  templateUrl: "add-friend-modal.page.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    InfoBlockComponent,
    TextInputComponent,
    IonButton,
    IonButtons,
    IonContent,
    IonFooter,
    IonHeader,
    IonIcon,
    IonLabel,
    IonSpinner,
    IonTitle,
    IonToolbar,
  ],
})
export class AddFriendModalPage {
  private modalCtrl = inject(ModalController);
  private serverActionsService = inject(ServerActionsService);

  emailOrHandle = "";
  problem?: "notFound" | "self";
  adding = createBusyState();

  constructor() {
    addIcons({ closeOutline, personAddOutline, personOutline, searchOutline });
  }

  cancel() {
    this.modalCtrl.dismiss();
  }

  private findUser() {
    const emailOrHandle = this.emailOrHandle.trim();
    const errorHandlers = {
      404: () => {
        this.problem = "notFound";
      },
    };

    if (emailOrHandle.lastIndexOf("@") > 0) {
      return this.serverActionsService.users.getUserProfileByEmail(
        { email: emailOrHandle },
        errorHandlers,
      );
    }
    return this.serverActionsService.users.getUserProfileByHandle(
      { handle: emailOrHandle.replace(/^@/, "") },
      errorHandlers,
    );
  }

  async add() {
    if (!this.emailOrHandle.trim()) return;
    this.problem = undefined;

    const user = await this.adding.run(async () => {
      const [me, foundUser] = await Promise.all([
        this.serverActionsService.users.getMe(),
        this.findUser(),
      ]);
      if (!me || !foundUser) return;
      if (foundUser.id === me.id) {
        this.problem = "self";
        return;
      }

      const friendship = await this.serverActionsService.users.createFriendship(
        {
          friendId: foundUser.id,
        },
        {
          404: () => {
            this.problem = "notFound";
          },
        },
      );
      return friendship ? foundUser : undefined;
    });
    if (user) this.modalCtrl.dismiss(user);
  }
}
