import { Injectable, inject } from "@angular/core";
import { ModalController } from "@ionic/angular";
import type { UserPublic } from "@recipesage/prisma";

import { ShareAccessModalComponent } from "../components/share-access-modal/share-access-modal.component";
import type { CollaborationReference } from "../utils/CollaborationReference";
import type { RecipeShareAccess } from "../utils/RecipeShareAccess";
import type { RecipeShareTarget } from "../utils/RecipeShareTarget";

interface ShareAccessOptions {
  user: UserPublic;
  recipeShares?: RecipeShareAccess[];
  collaboration?: CollaborationReference;
  viewedTarget?: RecipeShareTarget;
  canOpenPerson?: boolean;
}

@Injectable({
  providedIn: "root",
})
export class ShareAccessService {
  private modalCtrl = inject(ModalController);

  async open({
    user,
    recipeShares = [],
    collaboration,
    viewedTarget,
    canOpenPerson = false,
  }: ShareAccessOptions): Promise<{ shouldOpenPerson: boolean }> {
    const modal = await this.modalCtrl.create({
      component: ShareAccessModalComponent,
      componentProps: {
        user,
        initialRecipeShares: recipeShares,
        collaboration,
        viewedTarget,
        canOpenPerson,
      },
    });
    await modal.present();

    const { data } = await modal.onDidDismiss<{ shouldOpenPerson: boolean }>();
    return { shouldOpenPerson: !!data?.shouldOpenPerson };
  }
}
