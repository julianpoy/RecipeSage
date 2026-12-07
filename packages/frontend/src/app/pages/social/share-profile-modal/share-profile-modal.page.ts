import {
  Component,
  Input,
  type OnInit,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import { ModalController } from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";

import { ServerActionsService } from "../../../services/server-actions.service";
import { RouteMap } from "../../../services/util.service";
import { getShareLinkOrigin } from "../../../utils/serverConfig";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { CopyWithWebshareComponent } from "../../../components/copy-with-webshare/copy-with-webshare.component";
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonIcon,
  IonContent,
  IonItem,
  IonFooter,
  IonLabel,
  IonSpinner,
} from "@ionic/angular";
import {
  closeOutline,
  logoFacebook,
  logoPinterest,
  logoTwitter,
  mailOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";
import { resolveStorageLocation } from "../../../utils/resolveStorageLocation";

@Component({
  standalone: true,
  selector: "page-share-profile-modal",
  templateUrl: "share-profile-modal.page.html",
  styleUrls: ["share-profile-modal.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    CopyWithWebshareComponent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    IonItem,
    IonFooter,
    IonLabel,
    IonSpinner,
  ],
})
export class ShareProfileModalPage implements OnInit {
  private translate = inject(TranslateService);
  private serverActionsService = inject(ServerActionsService);
  private modalCtrl = inject(ModalController);

  @Input() handle!: string;
  @Input() userId!: string;
  @Input() profile!: any;

  profileUrl?: string;

  constructor() {
    addIcons({
      closeOutline,
      logoFacebook,
      logoPinterest,
      logoTwitter,
      mailOutline,
    });
    setTimeout(() => {
      if (this.handle) this.loadFromHandle(this.handle);
      if (this.userId) this.loadFromUserId(this.userId);
      if (this.profile) {
        this.profileUrl = this.getProfileUrl();
      }
    });
  }

  ngOnInit() {
    this.handle = "";
  }

  async loadFromHandle(handle: string) {
    this.profile = await this.serverActionsService.users.getUserProfileByHandle(
      { handle },
    );
    this.profileUrl = this.getProfileUrl();
  }

  async loadFromUserId(userId: string) {
    const profiles = await this.serverActionsService.users.getUserProfilesById({
      ids: [userId],
    });
    this.profile = profiles?.[0];
    this.profileUrl = this.getProfileUrl();
  }

  cancel() {
    this.modalCtrl.dismiss();
  }

  getProfileUrl() {
    if (!this.profile)
      return this.translate.instant(
        "pages.shareProfileModal.errorLoadingProfileUrl",
      );
    return `${getShareLinkOrigin()}/app${RouteMap.ProfilePage.getPath(
      `@${this.profile.handle}`,
    )}`;
  }

  private openShareUrl(url: string) {
    window.open(url, "_blank", "noopener");
  }

  openFacebook() {
    this.openShareUrl(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
        this.getProfileUrl(),
      )}`,
    );
  }

  async openTwitter() {
    const message = await this.translate
      .get("pages.shareProfileModal.shareTitle", { name: this.profile.name })
      .toPromise();

    this.openShareUrl(
      `https://twitter.com/intent/tweet?url=${encodeURIComponent(
        this.getProfileUrl(),
      )}&text=${encodeURIComponent(message)}`,
    );
  }

  async openPinterest() {
    const message = await this.translate
      .get("pages.shareProfileModal.shareTitle", { name: this.profile.name })
      .toPromise();

    const imageUrl = encodeURIComponent(
      resolveStorageLocation(
        this.profile.profileImages?.[0]?.image?.location || "",
      ),
    );
    const url = encodeURIComponent(this.getProfileUrl());

    this.openShareUrl(
      `https://pinterest.com/pin/create/button/?url=${url}&media=${imageUrl}&description=${encodeURIComponent(
        message,
      )}`,
    );
  }

  async openEmail() {
    const subject = await this.translate
      .get("pages.shareProfileModal.shareTitle", { name: this.profile.name })
      .toPromise();
    const message = await this.translate
      .get("pages.shareProfileModal.shareBody", { name: this.profile.name })
      .toPromise();
    const url = encodeURIComponent(` ${this.getProfileUrl()}`);

    this.openShareUrl(
      `mailto:info@example.com?&subject=${encodeURIComponent(
        subject,
      )}&body=${encodeURIComponent(message)}${url}`,
    );
  }
}
