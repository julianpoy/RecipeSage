import {
  Component,
  Input,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import {
  PopoverController,
  IonList,
  IonItem,
  IonLabel,
  IonIcon,
  IonSpinner,
} from "@ionic/angular";

import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { createBusyStateById } from "../../../utils/createBusyStateById";
import { preventPopoverBackdropDismissWhileBusy } from "../../../utils/preventPopoverBackdropDismissWhileBusy";
import {
  banOutline,
  flagOutline,
  linkOutline,
  personRemoveOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";

export type UserActionsPopoverAction =
  "shareProfile" | "removeFriend" | "report" | "block" | "unblock";

@Component({
  standalone: true,
  selector: "page-user-actions-popover",
  templateUrl: "user-actions-popover.page.html",
  styleUrls: ["user-actions-popover.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    IonList,
    IonItem,
    IonLabel,
    IonIcon,
    IonSpinner,
  ],
})
export class UserActionsPopoverPage {
  private popoverCtrl = inject(PopoverController);

  @Input() isBlockedByMe = false;
  @Input() isFriend = false;
  @Input() canShareProfile = false;
  @Input({ required: true }) runAction!: (
    action: UserActionsPopoverAction,
  ) => Promise<void>;

  runningAction = createBusyStateById();

  constructor() {
    addIcons({ banOutline, flagOutline, linkOutline, personRemoveOutline });
    preventPopoverBackdropDismissWhileBusy(() =>
      this.runningAction.isAnyBusy(),
    );
  }

  closeWithAction(action: UserActionsPopoverAction) {
    if (this.runningAction.isAnyBusy()) return;

    this.popoverCtrl.dismiss({
      action,
    });
  }

  async runActionAndClose(action: UserActionsPopoverAction) {
    if (this.runningAction.isAnyBusy()) return;

    await this.runningAction.run(action, () => this.runAction(action));
    this.popoverCtrl.dismiss();
  }
}
