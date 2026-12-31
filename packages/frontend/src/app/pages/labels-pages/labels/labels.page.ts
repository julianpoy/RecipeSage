import {
  Component,
  inject,
  ChangeDetectionStrategy,
  computed,
  effect,
} from "@angular/core";
import { Router } from "@angular/router";
import {
  AlertController,
  PopoverController,
  ModalController,
  NavController,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";

import { RouteMap, UtilService } from "../../../services/util.service";

import { LabelsPopoverPage } from "../labels-popover/labels-popover.page";
import { ManageLabelModalPage } from "../manage-label-modal/manage-label-modal.page";
import { PreferencesService } from "../../../services/preferences.service";
import { ManageLabelsPreferenceKey } from "@recipesage/util/shared";
import { ServerActionsService } from "../../../services/server-actions.service";
import type {
  LabelGroupSummary,
  LabelSummary,
  RecipeShareSummary,
} from "@recipesage/prisma";
import { NewLabelItemModalPage } from "../new-label-item-modal/new-label-item-modal.page";
import { ManageLabelGroupModalPage } from "../manage-label-group-modal/manage-label-group-modal.page";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { createBusyState } from "../../../utils/createBusyState";
import { formatNameList } from "../../../utils/formatNameList";
import { IS_NATIVE_IOS } from "../../../utils/isNativeIOS";
import { NullStateComponent } from "../../../components/null-state/null-state.component";
import { LoadErrorComponent } from "../../../components/load-error/load-error.component";
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonMenuButton,
  IonBackButton,
  IonButton,
  IonIcon,
  IonTitle,
  IonContent,
  IonSearchbar,
  IonList,
  IonListHeader,
  IonItemGroup,
  IonNote,
  IonItem,
  IonLabel,
  IonBadge,
  IonFab,
  IonFabButton,
  IonSpinner,
} from "@ionic/angular";
import {
  addOutline,
  closeOutline,
  folderOpenOutline,
  optionsOutline,
  pencilOutline,
  pricetagOutline,
  pricetagsOutline,
  trashOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "page-labels",
  templateUrl: "labels.page.html",
  styleUrls: ["labels.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    NullStateComponent,
    LoadErrorComponent,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonMenuButton,
    IonBackButton,
    IonButton,
    IonIcon,
    IonTitle,
    IonContent,
    IonSearchbar,
    IonList,
    IonListHeader,
    IonItemGroup,
    IonNote,
    IonItem,
    IonLabel,
    IonBadge,
    IonFab,
    IonFabButton,
    IonSpinner,
  ],
})
export class LabelsPage {
  constructor() {
    addIcons({
      addOutline,
      closeOutline,
      folderOpenOutline,
      optionsOutline,
      pencilOutline,
      pricetagOutline,
      pricetagsOutline,
      trashOutline,
    });

    if (this.router.currentNavigation()?.extras.state?.showBack) {
      this.showBack = true;
    }

    effect(() => {
      const labels = this.labelsQuery.value();
      const labelGroups = this.labelGroupsQuery.value();
      if (!labels || !labelGroups) return;
      this.processLabels(labels, labelGroups);
    });
  }

  private navCtrl = inject(NavController);
  private router = inject(Router);
  private translate = inject(TranslateService);
  private popoverCtrl = inject(PopoverController);
  private alertCtrl = inject(AlertController);
  private modalCtrl = inject(ModalController);
  private utilService = inject(UtilService);
  private preferencesService = inject(PreferencesService);
  private serverActionsService = inject(ServerActionsService);

  isNativeIOS = IS_NATIVE_IOS;

  showBack = false;
  defaultBackHref: string = RouteMap.MorePage.getPath();

  preferences = this.preferencesService.preferences;
  preferenceKeys = ManageLabelsPreferenceKey;

  private labelsQuery = this.serverActionsService.labels.getLabelsAsSignal();
  private labelGroupsQuery =
    this.serverActionsService.labelGroups.getLabelGroupsAsSignal();
  hasLabels = computed(
    () => !!this.labelsQuery.value() && !!this.labelGroupsQuery.value(),
  );
  labelsStatus = computed(() => {
    if (this.hasLabels()) return "ready";
    const statuses = [
      this.labelsQuery.status(),
      this.labelGroupsQuery.status(),
    ];
    return statuses.includes("loading") ? "loading" : "error";
  });
  labels: LabelSummary[] = [];
  labelGroups: LabelGroupSummary[] = [];
  private recipeSharesQuery =
    this.serverActionsService.recipeShares.getRecipeSharesAsSignal(
      { direction: "sharedByMe" },
      {
        "*": () => {},
      },
    );
  private meQuery = this.serverActionsService.users.getMeAsSignal();
  private profileItemsQuery =
    this.serverActionsService.users.getMyPublicProfileItemsAsSignal({
      "*": () => {},
    });
  labelIdsOnPublicProfile = computed(
    () =>
      new Set(
        this.meQuery.value()?.enableProfile
          ? this.profileItemsQuery.value()?.map(({ label }) => label?.id)
          : [],
      ),
  );
  sharedWithNamesByLabelId = computed(() => {
    const namesByLabelId = new Map<string, string[]>();
    for (const { label, recipientUser } of this.recipeSharesQuery.value()
      ?.sharedByMe ?? []) {
      if (!label) continue;
      namesByLabelId.set(label.id, [
        ...(namesByLabelId.get(label.id) ?? []),
        recipientUser.name,
      ]);
    }
    return new Map(
      Array.from(namesByLabelId, ([labelId, names]) => [
        labelId,
        this.formatNames(names),
      ]),
    );
  });

  searchText = "";
  filteredLabels: LabelSummary[] = [];
  filteredLabelGroups: LabelGroupSummary[] = [];

  deletingSelectedLabels = createBusyState();
  selectedLabelIds: string[] = [];
  selectionMode = false;

  ionViewWillEnter() {
    this.clearSelectedLabels();
    this.load();
  }

  async load() {
    await Promise.all([
      this.labelsQuery.refresh(),
      this.labelGroupsQuery.refresh(),
      this.recipeSharesQuery.refresh(),
      this.meQuery.refresh(),
      this.profileItemsQuery.refresh(),
    ]);
  }

  private formatNames(names: string[]) {
    return formatNameList(names, this.utilService.getCurrentLocale());
  }

  private getNamesLosingLabels(
    recipeShares: RecipeShareSummary[],
    labelIds: string[],
  ) {
    const allRecipesUserIds = recipeShares
      .filter(({ type }) => type === "ALL_RECIPES")
      .map(({ recipientUser }) => recipientUser.id);
    const namesByUserId = new Map(
      recipeShares
        .filter(
          ({ label, recipientUser }) =>
            label &&
            labelIds.includes(label.id) &&
            !allRecipesUserIds.includes(recipientUser.id),
        )
        .map(({ recipientUser }) => [recipientUser.id, recipientUser.name]),
    );
    return this.formatNames([...namesByUserId.values()]);
  }

  private processLabels(
    labels: LabelSummary[],
    labelGroups: LabelGroupSummary[],
  ) {
    this.labels = [...labels].sort((a, b) => a.title.localeCompare(b.title));
    this.labelGroups = [...labelGroups].sort((a, b) =>
      a.title.localeCompare(b.title),
    );

    this.selectedLabelIds = this.selectedLabelIds.filter((labelId) =>
      this.labels.some((label) => label.id === labelId),
    );

    this.applyFilter();
  }

  onSearchInput() {
    this.applyFilter();
  }

  applyFilter() {
    const term = this.searchText.trim().toLowerCase();

    if (!term) {
      this.filteredLabels = this.labels;
      this.filteredLabelGroups = this.labelGroups;
      return;
    }

    this.filteredLabels = this.labels.filter((label) =>
      label.title.toLowerCase().includes(term),
    );
    this.filteredLabelGroups = this.labelGroups.filter((labelGroup) =>
      labelGroup.title.toLowerCase().includes(term),
    );
  }

  async presentPopover(event: Event) {
    const popover = await this.popoverCtrl.create({
      component: LabelsPopoverPage,
      componentProps: {
        selectionMode: this.selectionMode,
      },
      event,
    });

    popover.onDidDismiss().then(({ data }) => {
      if (!data) return;
      if (typeof data.selectionMode === "boolean") {
        this.selectionMode = data.selectionMode;
        if (!this.selectionMode) {
          this.clearSelectedLabels();
        }
      }
    });

    popover.present();
  }

  trackByFn(_: number, item: { id: string }) {
    return item.id;
  }

  async new() {
    const newModal = await this.modalCtrl.create({
      component: NewLabelItemModalPage,
    });

    newModal.onDidDismiss().then(() => {
      this.load();
    });

    newModal.present();
  }

  async manageLabelGroup(labelGroup: LabelGroupSummary) {
    const manageModal = await this.modalCtrl.create({
      component: ManageLabelGroupModalPage,
      componentProps: {
        labelGroup,
      },
    });

    manageModal.onDidDismiss().then(() => {
      this.load();
    });

    manageModal.present();
  }

  async manageLabel(label: LabelSummary) {
    const manageModal = await this.modalCtrl.create({
      component: ManageLabelModalPage,
      componentProps: {
        label,
      },
    });

    manageModal.onDidDismiss().then(() => {
      this.load();
    });

    manageModal.present();
  }

  selectLabel(label: LabelSummary) {
    const index = this.selectedLabelIds.indexOf(label.id);
    if (index > -1) {
      this.selectedLabelIds.splice(index, 1);
    } else {
      this.selectedLabelIds.push(label.id);
    }
  }

  clearSelectedLabels() {
    this.selectionMode = false;
    this.selectedLabelIds = [];
  }

  async deleteSelectedLabels() {
    const recipeShares = await this.deletingSelectedLabels.run(() =>
      this.serverActionsService.recipeShares.getRecipeShares({
        direction: "sharedByMe",
      }),
    );
    if (!recipeShares) return;

    const labelTitles = this.selectedLabelIds
      .map(
        (labelId) => this.labels.find((label) => label.id === labelId)?.title,
      )
      .filter((labelTitle) => !!labelTitle)
      .join(", ");

    const header = await this.translate
      .get("pages.labels.modal.delete.header")
      .toPromise();
    const names = this.getNamesLosingLabels(
      recipeShares.sharedByMe,
      this.selectedLabelIds,
    );
    const message = names
      ? await this.translate
          .get("pages.labels.modal.delete.messageShared", {
            labelTitles,
            names,
          })
          .toPromise()
      : await this.translate
          .get("pages.labels.modal.delete.message", { labelTitles })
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
          handler: () => {},
        },
        {
          text: del,
          role: "destructive",
          cssClass: "alertDanger",
        },
      ],
    });
    await alert.present();

    const { role } = await alert.onDidDismiss();
    if (role !== "destructive") return;

    const response = await this.deletingSelectedLabels.run(() =>
      this.serverActionsService.labels.deleteLabels({
        ids: this.selectedLabelIds,
        includeAttachedRecipes: false,
      }),
    );
    if (!response) return;

    this.clearSelectedLabels();

    await this.load();
  }

  browseLabelRecipes(label: LabelSummary) {
    this.navCtrl.navigateForward(
      RouteMap.HomePage.getPath("main", {
        selectedLabels: [label.title],
      }),
      {
        state: {
          showBack: true,
        },
      },
    );
  }

  formatDate(input: string | number | Date) {
    return this.utilService.formatDate(input);
  }

  labelTrackBy(_index: number, label: LabelSummary): any {
    return label.id;
  }

  labelGroupTrackBy(_index: number, labelGroup: LabelGroupSummary): any {
    return labelGroup.id;
  }
}
