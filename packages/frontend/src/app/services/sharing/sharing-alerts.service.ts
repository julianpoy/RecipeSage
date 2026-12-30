import { Injectable, inject } from "@angular/core";
import { ActionSheetController, AlertController } from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import type { RecipeShareSummary, UserPublic } from "@recipesage/prisma";

import { formatNameList } from "../../utils/formatNameList";
import type { ShoppingListOrMealPlan } from "../../utils/sharing/ShoppingListOrMealPlan";
import type { ShoppingListOrMealPlanReference } from "../../utils/sharing/ShoppingListOrMealPlanReference";
import type { ShareableRecipes } from "../../utils/sharing/ShareableRecipes";
import { getShareableRecipes } from "../../utils/sharing/getShareableRecipes";
import { UtilService } from "../util.service";

type ReceivedShareOption = "open" | "leave" | undefined;

@Injectable({
  providedIn: "root",
})
export class SharingAlertsService {
  private actionSheetCtrl = inject(ActionSheetController);
  private alertCtrl = inject(AlertController);
  private translate = inject(TranslateService);
  private utilService = inject(UtilService);

  async confirmStopSharing(
    user: UserPublic,
    targets: ShareableRecipes[],
    openedFromTitle?: string,
  ): Promise<boolean> {
    const { name } = user;
    const message = openedFromTitle
      ? await this.translate
          .get("services.sharingAlerts.stopSharing.messageAllSharedRecipes", {
            name,
            title: openedFromTitle,
          })
          .toPromise()
      : await this.translate
          .get("services.sharingAlerts.stopSharing.message", { name })
          .toPromise();
    return this.confirm({
      header: await this.getStopSharingHeader(name, targets),
      message,
      confirm: await this.translate
        .get("services.sharingAlerts.stopSharing")
        .toPromise(),
    });
  }

  async confirmStopSharingListOrPlan(
    { name }: UserPublic,
    { title }: ShoppingListOrMealPlanReference,
  ): Promise<boolean> {
    return this.confirm({
      header: await this.translate
        .get("services.sharingAlerts.stopSharing.header", { title, name })
        .toPromise(),
      message: await this.translate
        .get("services.sharingAlerts.stopSharing.messageListOrPlan", { name })
        .toPromise(),
      confirm: await this.translate
        .get("services.sharingAlerts.stopSharing")
        .toPromise(),
    });
  }

  private async getStopSharingHeader(
    name: string,
    targets: ShareableRecipes[],
  ): Promise<string> {
    if (targets.some((target) => target.type === "ALL_RECIPES")) {
      return this.translate
        .get("services.sharingAlerts.stopSharing.headerAllRecipes", { name })
        .toPromise();
    }

    const title = this.formatTitles(targets);
    return targets.every((target) => target.type === "LABEL")
      ? this.translate
          .get("services.sharingAlerts.stopSharing.headerLabel", {
            label: title,
            name,
          })
          .toPromise()
      : this.translate
          .get("services.sharingAlerts.stopSharing.header", { title, name })
          .toPromise();
  }

  async confirmChangeForAllSharedRecipes(
    user: UserPublic,
    targets: ShareableRecipes[],
    openedFromTitle: string,
  ): Promise<boolean> {
    const { name } = user;
    const confirm = await this.translate
      .get("services.sharingAlerts.changeForAllSharedRecipes.confirm")
      .toPromise();
    if (targets.some((target) => target.type === "ALL_RECIPES")) {
      return this.confirm({
        header: await this.translate
          .get(
            "services.sharingAlerts.changeForAllSharedRecipes.headerAllRecipes",
          )
          .toPromise(),
        message: await this.translate
          .get(
            "services.sharingAlerts.changeForAllSharedRecipes.messageAllRecipes",
            {
              name,
              title: openedFromTitle,
            },
          )
          .toPromise(),
        confirm,
        isDestructive: false,
      });
    }

    const label = this.formatTitles(targets);
    return this.confirm({
      header: await this.translate
        .get("services.sharingAlerts.changeForAllSharedRecipes.headerLabel", {
          label,
        })
        .toPromise(),
      message: await this.translate
        .get("services.sharingAlerts.changeForAllSharedRecipes.messageLabel", {
          name,
          label,
          title: openedFromTitle,
        })
        .toPromise(),
      confirm,
      isDestructive: false,
    });
  }

  private formatTitles(targets: ShareableRecipes[]) {
    return formatNameList(
      targets.flatMap((target) =>
        target.type === "ALL_RECIPES" ? [] : target.title,
      ),
      this.utilService.getCurrentLocale(),
    );
  }

  async confirmDiscardChanges(): Promise<boolean> {
    return this.confirm({
      header: await this.translate
        .get("services.sharingAlerts.discard.header")
        .toPromise(),
      message: await this.translate
        .get("services.unsavedChanges.message")
        .toPromise(),
      confirm: await this.translate
        .get("services.sharingAlerts.discard.confirm")
        .toPromise(),
    });
  }

  async presentReceivedRecipeShareOptions(
    recipeShare: RecipeShareSummary,
  ): Promise<ReceivedShareOption> {
    const target = getShareableRecipes(recipeShare);
    const title =
      target.type === "ALL_RECIPES"
        ? await this.translate
            .get("services.sharingAlerts.allRecipes")
            .toPromise()
        : target.title;
    return this.presentReceivedOptions(title, {
      header: await this.translate
        .get("services.sharingAlerts.leave.header")
        .toPromise(),
      message: await this.translate
        .get("services.sharingAlerts.leave.message", {
          name: recipeShare.ownerUser.name,
        })
        .toPromise(),
      confirm: await this.translate
        .get("services.sharingAlerts.leave")
        .toPromise(),
    });
  }

  async presentReceivedShoppingListOrMealPlanOptions({
    title,
    ownerUser,
  }: ShoppingListOrMealPlan): Promise<ReceivedShareOption> {
    return this.presentReceivedOptions(title, {
      header: await this.translate
        .get("services.sharingAlerts.leaveListOrPlan.header", { title })
        .toPromise(),
      message: await this.translate
        .get("services.sharingAlerts.leaveListOrPlan.message", {
          name: ownerUser.name,
        })
        .toPromise(),
      confirm: await this.translate
        .get("services.sharingAlerts.leaveListOrPlan")
        .toPromise(),
    });
  }

  private async presentReceivedOptions(
    title: string,
    leaveTexts: { header: string; message: string; confirm: string },
  ): Promise<ReceivedShareOption> {
    const open = await this.translate
      .get("services.sharingAlerts.open")
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();

    const actionSheet = await this.actionSheetCtrl.create({
      header: title,
      buttons: [
        {
          text: open,
          data: "open",
        },
        {
          text: leaveTexts.confirm,
          role: "destructive",
          data: "leave",
        },
        {
          text: cancel,
          role: "cancel",
        },
      ],
    });
    await actionSheet.present();

    const { data: option } =
      await actionSheet.onDidDismiss<ReceivedShareOption>();
    if (option !== "leave") return option;
    return (await this.confirm(leaveTexts)) ? option : undefined;
  }

  async confirmRemoveFriend(
    name: string,
    shared: { hasRecipes: boolean; hasListsOrPlans: boolean },
  ): Promise<boolean> {
    const messageKey = this.getRemoveFriendMessageKey(shared);
    return this.confirm({
      header: await this.translate
        .get("services.sharingAlerts.removeFriend.header", { name })
        .toPromise(),
      message: messageKey
        ? await this.translate.get(messageKey, { name }).toPromise()
        : undefined,
      confirm: await this.translate
        .get("services.sharingAlerts.removeFriend.confirm")
        .toPromise(),
    });
  }

  private getRemoveFriendMessageKey({
    hasRecipes,
    hasListsOrPlans,
  }: {
    hasRecipes: boolean;
    hasListsOrPlans: boolean;
  }) {
    if (hasRecipes && hasListsOrPlans) {
      return "services.sharingAlerts.removeFriend.sharingEverythingMessage";
    }
    if (hasRecipes) return "services.sharingAlerts.removeFriend.sharingMessage";
    if (hasListsOrPlans) {
      return "services.sharingAlerts.removeFriend.sharingListsOrPlansMessage";
    }
    return undefined;
  }

  async confirmCancelRequest(name: string): Promise<boolean> {
    return this.confirm({
      header: await this.translate
        .get("services.sharingAlerts.cancelRequest.header")
        .toPromise(),
      message: await this.translate
        .get("services.sharingAlerts.cancelRequest.message", { name })
        .toPromise(),
      confirm: await this.translate
        .get("services.sharingAlerts.cancelRequest.confirm")
        .toPromise(),
      cancel: await this.translate
        .get("services.sharingAlerts.cancelRequest.keep")
        .toPromise(),
    });
  }

  private async confirm({
    header,
    message,
    confirm,
    cancel,
    isDestructive = true,
  }: {
    header: string;
    message?: string;
    confirm: string;
    cancel?: string;
    isDestructive?: boolean;
  }): Promise<boolean> {
    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text:
            cancel ?? (await this.translate.get("generic.cancel").toPromise()),
          role: "cancel",
        },
        {
          text: confirm,
          role: isDestructive ? "destructive" : "confirm",
          cssClass: isDestructive ? "alertDanger" : undefined,
        },
      ],
    });
    await alert.present();

    const { role } = await alert.onDidDismiss();
    return role === "destructive" || role === "confirm";
  }
}
