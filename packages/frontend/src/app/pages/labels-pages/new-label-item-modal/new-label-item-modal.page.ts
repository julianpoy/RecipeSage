import {
  Component,
  Input,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import {
  ModalController,
  AlertController,
  ToggleCustomEvent,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import type { LabelGroupSummary, LabelSummary } from "@recipesage/prisma";
import { ServerActionsService } from "../../../services/server-actions.service";
import { createBusyState } from "../../../utils/createBusyState";
import {
  SelectableItem,
  SelectMultipleItemsComponent,
} from "../../../components/select-multiple-items/select-multiple-items.component";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { TextInputComponent } from "../../../components/forms/text-input/text-input.component";
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonButton,
  IonIcon,
  IonTitle,
  IonContent,
  IonItem,
  IonLabel,
  IonToggle,
  IonFooter,
  IonList,
  IonItemGroup,
  IonNote,
  IonSpinner,
} from "@ionic/angular";
import {
  arrowBackOutline,
  closeOutline,
  pricetagOutline,
  pricetagsOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "page-new-label-item-modal",
  templateUrl: "new-label-item-modal.page.html",
  styleUrls: ["new-label-item-modal.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    SelectMultipleItemsComponent,
    TextInputComponent,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonButton,
    IonIcon,
    IonTitle,
    IonContent,
    IonItem,
    IonLabel,
    IonToggle,
    IonFooter,
    IonList,
    IonItemGroup,
    IonNote,
    IonSpinner,
  ],
})
export class NewLabelItemModalPage {
  constructor() {
    addIcons({
      arrowBackOutline,
      closeOutline,
      pricetagOutline,
      pricetagsOutline,
    });
  }

  private translate = inject(TranslateService);
  private modalCtrl = inject(ModalController);
  private alertCtrl = inject(AlertController);
  private serverActionsService = inject(ServerActionsService);

  @Input({
    required: false,
  })
  labelGroup?: LabelGroupSummary;

  type: "label" | "group" | null = null;

  title: string = "";
  labels: LabelSummary[] = [];
  ungroupedLabels: LabelSummary[] = [];
  selectedLabels: LabelSummary[] = [];

  warnWhenNotPresent = false;

  saving = createBusyState();

  async ionViewWillEnter() {
    if (this.labelGroup) {
      this.type = "group";
      this.title = this.labelGroup.title;
    }
    const labelsResult = await this.serverActionsService.labels.getLabels();
    if (labelsResult) {
      this.labels = labelsResult.sort((a, b) => a.title.localeCompare(b.title));
      this.ungroupedLabels = this.labels.filter((label) => {
        return !label.labelGroupId;
      });

      if (this.labelGroup) {
        // Dialogue was opened with a label
        for (const label of labelsResult) {
          if (label.labelGroupId === this.labelGroup.id) {
            this.selectedLabels.push(label);
          }
        }
      }
    }
  }

  warnToggle(event: ToggleCustomEvent) {
    this.warnWhenNotPresent = event.detail.checked;
  }

  cancel() {
    this.modalCtrl.dismiss();
  }

  mapLabelsToSelectableItems(labels: LabelSummary[]) {
    const mapped = labels.map((label) => ({
      id: label.id,
      title: label.title,
      icon: "pricetag-outline",
    }));

    return mapped;
  }

  selectedLabelsChange(selectedLabels: SelectableItem[]) {
    const labelsById = this.labels.reduce(
      (acc, label) => {
        acc[label.id] = label;
        return acc;
      },
      {} as Record<string, LabelSummary>,
    );

    this.selectedLabels = selectedLabels
      .map((selectedLabel) => labelsById[selectedLabel.id])
      .filter((label) => label);
  }

  save() {
    if (this.type === "label") {
      this.saveLabel();
    }
    if (this.type === "group") {
      this.saveLabelGroup();
    }
  }

  async saveLabel() {
    if (!this.title) return;

    await this.saving.run(async () => {
      await this.serverActionsService.labels.createLabel(
        {
          title: this.title,
          labelGroupId: null,
        },
        {
          400: async () => {
            const header = await this.translate
              .get("generic.error")
              .toPromise();
            const message = await this.translate
              .get("pages.newLabelItemModal.badLabelMessage")
              .toPromise();
            const okay = await this.translate.get("generic.okay").toPromise();

            const alert = await this.alertCtrl.create({
              header,
              message,
              buttons: [okay],
            });

            await alert.present();
          },
          409: async () => {
            const header = await this.translate
              .get("generic.error")
              .toPromise();
            const message = await this.translate
              .get("pages.newLabelItemModal.existingConflict")
              .toPromise();
            const okay = await this.translate.get("generic.okay").toPromise();

            const alert = await this.alertCtrl.create({
              header,
              message,
              buttons: [okay],
            });

            await alert.present();
          },
        },
      );

      this.cancel();
    });
  }

  async saveLabelGroup() {
    if (!this.title) return;

    if (!this.selectedLabels.length) {
      const header = await this.translate
        .get("pages.manageLabelGroupModal.noLabelsSelected")
        .toPromise();
      const message = await this.translate
        .get("pages.manageLabelGroupModal.noLabelsSelectedMessage")
        .toPromise();
      const ignore = await this.translate.get("generic.ignore").toPromise();
      const cancel = await this.translate.get("generic.cancel").toPromise();

      const alert = await this.alertCtrl.create({
        header,
        message,
        buttons: [
          {
            text: ignore,
            handler: () => this._saveLabelGroup(),
          },
          {
            text: cancel,
            role: "cancel",
          },
        ],
      });

      await alert.present();

      return;
    }

    return this._saveLabelGroup();
  }

  async _saveLabelGroup() {
    if (!this.title) return;

    const result = await this.saving.run(() =>
      this.serverActionsService.labelGroups.createLabelGroup(
        {
          title: this.title,
          labelIds: this.selectedLabels.map(
            (selectedLabel) => selectedLabel.id,
          ),
          warnWhenNotPresent: this.warnWhenNotPresent,
        },
        {
          409: async () => {
            const header = await this.translate
              .get("pages.manageLabelGroupModal.conflict")
              .toPromise();
            const message = await this.translate
              .get("pages.manageLabelGroupModal.conflictMessage")
              .toPromise();
            const okay = await this.translate.get("generic.okay").toPromise();

            const alert = await this.alertCtrl.create({
              header,
              message,
              buttons: [
                {
                  text: okay,
                  role: "cancel",
                },
              ],
            });

            alert.present();
          },
        },
      ),
    );
    if (result) {
      this.cancel();
    }
  }
}
