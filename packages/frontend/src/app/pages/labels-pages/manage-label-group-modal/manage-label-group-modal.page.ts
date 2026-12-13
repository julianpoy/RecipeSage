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
  IonTitle,
  IonButtons,
  IonButton,
  IonIcon,
  IonContent,
  IonItem,
  IonList,
  IonItemGroup,
  IonNote,
  IonToggle,
  IonLabel,
  IonFooter,
  IonSpinner,
} from "@ionic/angular";
import { closeOutline } from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "page-manage-label-group-modal",
  templateUrl: "manage-label-group-modal.page.html",
  styleUrls: ["manage-label-group-modal.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    TextInputComponent,
    SelectMultipleItemsComponent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    IonItem,
    IonList,
    IonItemGroup,
    IonNote,
    IonToggle,
    IonLabel,
    IonFooter,
    IonSpinner,
  ],
})
export class ManageLabelGroupModalPage {
  constructor() {
    addIcons({ closeOutline });
  }

  private translate = inject(TranslateService);
  private modalCtrl = inject(ModalController);
  private alertCtrl = inject(AlertController);
  private serverActionsService = inject(ServerActionsService);

  @Input({
    required: true,
  })
  labelGroup!: LabelGroupSummary;

  title: string = "";
  labels: LabelSummary[] = [];
  ungroupedLabels: LabelSummary[] = [];
  selectedLabels: LabelSummary[] = [];

  warnWhenNotPresent: boolean = false;

  saving = createBusyState();
  deleting = createBusyState();

  async ionViewWillEnter() {
    this.title = this.labelGroup.title;
    this.warnWhenNotPresent = this.labelGroup.warnWhenNotPresent;

    const labelsResult = await this.serverActionsService.labels.getLabels();
    if (labelsResult) {
      this.labels = labelsResult.sort((a, b) => a.title.localeCompare(b.title));
      this.ungroupedLabels = this.labels.filter((label) => {
        return !label.labelGroupId;
      });

      for (const label of this.labels) {
        if (label.labelGroupId === this.labelGroup.id) {
          this.selectedLabels.push(label);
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

  async save() {
    if (!this.title) return;

    const result = await this.saving.run(() =>
      this.serverActionsService.labelGroups.updateLabelGroup(
        {
          id: this.labelGroup.id,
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

  async _delete() {
    await this.deleting.run(async () => {
      await this.serverActionsService.labelGroups.deleteLabelGroup({
        id: this.labelGroup.id,
      });

      this.cancel();
    });
  }

  async delete() {
    const header = await this.translate
      .get("pages.manageLabelGroupModal.delete.header")
      .toPromise();
    const message = await this.translate
      .get("pages.manageLabelGroupModal.delete.message", {
        title: this.labelGroup.title,
      })
      .toPromise();
    const cancel = await this.translate.get("generic.cancel").toPromise();
    const del = await this.translate.get("generic.delete").toPromise();

    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        {
          text: cancel,
          role: "cancel",
        },
        {
          text: del,
          cssClass: "alertDanger",
          handler: () => {
            this._delete();
          },
        },
      ],
    });
    alert.present();
  }
}
