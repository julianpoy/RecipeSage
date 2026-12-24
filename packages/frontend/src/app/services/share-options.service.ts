import { Injectable, inject } from "@angular/core";
import { ActionSheetController, AlertController } from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import type { RecipeShareSummary, UserPublic } from "@recipesage/prisma";

import type { Collaboration } from "../utils/Collaboration";
import type { RecipeShareTarget } from "../utils/RecipeShareTarget";
import { formatNameList } from "../utils/formatNameList";
import { getRecipeShareTarget } from "../utils/getRecipeShareTarget";
import { CollaborationsService } from "./collaborations.service";
import { ServerActionsService } from "./server-actions.service";
import { UtilService } from "./util.service";

type ShareOptionsResult = "changed" | "open" | undefined;

@Injectable({
  providedIn: "root",
})
export class ShareOptionsService {
  private actionSheetCtrl = inject(ActionSheetController);
  private alertCtrl = inject(AlertController);
  private translate = inject(TranslateService);
  private collaborationsService = inject(CollaborationsService);
  private serverActionsService = inject(ServerActionsService);
  private utilService = inject(UtilService);

  async confirmStopSharing(
    user: UserPublic,
    targets: RecipeShareTarget[],
    viewedItemTitle?: string,
  ): Promise<boolean> {
    const existing =
      await this.serverActionsService.recipeShares.getRecipeShares({
        userId: user.id,
      });
    if (!existing) return false;

    const { name } = user;
    const message = viewedItemTitle
      ? await this.translate
          .get("services.shareOptions.stopSharing.messageBroader", {
            name,
            title: viewedItemTitle,
          })
          .toPromise()
      : await this.translate
          .get(
            existing.sharedByMe.length > targets.length
              ? "services.shareOptions.stopSharing.messageOtherShares"
              : "services.shareOptions.stopSharing.message",
            { name },
          )
          .toPromise();
    return this.confirm(
      await this.getStopSharingHeader(name, targets),
      message,
      await this.translate.get("services.shareOptions.stopSharing").toPromise(),
    );
  }

  private async getStopSharingHeader(
    name: string,
    targets: RecipeShareTarget[],
  ): Promise<string> {
    if (targets.some((target) => target.type === "ALL_RECIPES")) {
      return this.translate
        .get("services.shareOptions.stopSharing.headerAllRecipes", { name })
        .toPromise();
    }

    const title = this.formatTitles(targets);
    return targets.every((target) => target.type === "LABEL")
      ? this.translate
          .get("services.shareOptions.stopSharing.headerLabel", {
            label: title,
            name,
          })
          .toPromise()
      : this.translate
          .get("services.shareOptions.stopSharing.header", { title, name })
          .toPromise();
  }

  async confirmBroaderChange(
    user: UserPublic,
    targets: RecipeShareTarget[],
    viewedItemTitle: string,
  ): Promise<boolean> {
    const { name } = user;
    const confirm = await this.translate
      .get("services.shareOptions.broaderChange.confirm")
      .toPromise();
    if (targets.some((target) => target.type === "ALL_RECIPES")) {
      return this.confirm(
        await this.translate
          .get("services.shareOptions.broaderChange.headerAllRecipes")
          .toPromise(),
        await this.translate
          .get("services.shareOptions.broaderChange.messageAllRecipes", {
            name,
            title: viewedItemTitle,
          })
          .toPromise(),
        confirm,
        false,
      );
    }

    const label = this.formatTitles(targets);
    return this.confirm(
      await this.translate
        .get("services.shareOptions.broaderChange.headerLabel", { label })
        .toPromise(),
      await this.translate
        .get("services.shareOptions.broaderChange.messageLabel", {
          name,
          label,
          title: viewedItemTitle,
        })
        .toPromise(),
      confirm,
      false,
    );
  }

  private formatTitles(targets: RecipeShareTarget[]) {
    return formatNameList(
      targets.flatMap((target) =>
        target.type === "ALL_RECIPES" ? [] : target.title,
      ),
      this.utilService.getCurrentLocale(),
    );
  }

  async confirmDiscardChanges(): Promise<boolean> {
    return this.confirm(
      await this.translate
        .get("services.shareOptions.discard.header")
        .toPromise(),
      await this.translate.get("services.unsavedChanges.message").toPromise(),
      await this.translate
        .get("services.shareOptions.discard.confirm")
        .toPromise(),
    );
  }

  async presentReceivedRecipeShareOptions(
    recipeShare: RecipeShareSummary,
  ): Promise<ShareOptionsResult> {
    const { name } = recipeShare.ownerUser;
    const leave = await this.translate
      .get("services.shareOptions.leave")
      .toPromise();
    const option = await this.presentReceivedOptions(
      await this.getTitle(getRecipeShareTarget(recipeShare)),
      leave,
    );
    if (option !== "leave") return option;

    const existing =
      await this.serverActionsService.recipeShares.getRecipeShares({
        userId: recipeShare.ownerUser.id,
      });
    if (!existing) return;

    const isConfirmed = await this.confirm(
      await this.translate
        .get("services.shareOptions.leave.header")
        .toPromise(),
      await this.translate
        .get(
          existing.sharedWithMe.length > 1
            ? "services.shareOptions.leave.messageOtherShares"
            : "services.shareOptions.leave.message",
          { name },
        )
        .toPromise(),
      leave,
    );
    if (!isConfirmed) return;

    return (await this.deleteRecipeShare(recipeShare.id))
      ? "changed"
      : undefined;
  }

  async presentReceivedCollaborationOptions(
    collaboration: Collaboration,
  ): Promise<ShareOptionsResult> {
    const { title, ownerUser } = collaboration;
    const leave = await this.translate
      .get("services.shareOptions.leaveCollaboration")
      .toPromise();
    const option = await this.presentReceivedOptions(title, leave);
    if (option !== "leave") return option;

    const isConfirmed = await this.confirm(
      await this.translate
        .get("services.shareOptions.leaveCollaboration.header", { title })
        .toPromise(),
      await this.translate
        .get("services.shareOptions.leaveCollaboration.message", {
          name: ownerUser.name,
        })
        .toPromise(),
      leave,
    );
    if (!isConfirmed) return;

    const response = await this.collaborationsService.leave(collaboration);
    return response ? "changed" : undefined;
  }

  private async deleteRecipeShare(id: string): Promise<boolean> {
    const response =
      await this.serverActionsService.recipeShares.deleteRecipeShares({
        ids: [id],
      });
    return !!response;
  }

  private async presentReceivedOptions(
    header: string,
    leave: string,
  ): Promise<"open" | "leave" | undefined> {
    const open = await this.translate
      .get("services.shareOptions.open")
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();

    const actionSheet = await this.actionSheetCtrl.create({
      header,
      buttons: [
        {
          text: open,
          data: "open",
        },
        {
          text: leave,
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

    const { data } = await actionSheet.onDidDismiss<"open" | "leave">();
    return data;
  }

  private async getTitle(target: RecipeShareTarget): Promise<string> {
    return target.type === "ALL_RECIPES"
      ? this.translate.get("services.shareOptions.allRecipes").toPromise()
      : target.title;
  }

  private async confirm(
    header: string,
    message: string,
    confirm: string,
    isDestructive = true,
  ): Promise<boolean> {
    const cancel = await this.translate.get("generic.cancel").toPromise();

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
