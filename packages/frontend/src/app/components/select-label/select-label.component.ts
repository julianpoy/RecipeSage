import {
  Component,
  Input,
  Output,
  EventEmitter,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";
import { ServerActionsService } from "../../services/server-actions.service";
import type { LabelSummary } from "@recipesage/prisma";
import {
  IonList,
  IonItemGroup,
  IonItem,
  IonIcon,
  IonLabel,
  IonSearchbar,
  IonSpinner,
} from "@ionic/angular";
import {
  folderOpenOutline,
  pricetagOutline,
  closeOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";

@Component({
  standalone: true,
  selector: "select-label",
  templateUrl: "select-label.component.html",
  styleUrls: ["./select-label.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    IonList,
    IonItemGroup,
    IonItem,
    IonIcon,
    IonLabel,
    IonSearchbar,
    IonSpinner,
  ],
})
export class SelectLabelComponent {
  private serverActionsService = inject(ServerActionsService);

  searchText = "";

  _selectedLabel?: LabelSummary;
  @Input()
  get selectedLabel() {
    return this._selectedLabel;
  }

  set selectedLabel(val) {
    this._selectedLabel = val;
    this.selectedLabelChange.emit(this._selectedLabel);
  }

  @Output() selectedLabelChange = new EventEmitter<LabelSummary>();

  labels: LabelSummary[] = [];
  results: LabelSummary[] = [];
  loading = true;

  constructor() {
    addIcons({ folderOpenOutline, pricetagOutline, closeOutline });
    this.load();
  }

  async load() {
    const response = await this.serverActionsService.labels.getLabels();
    this.loading = false;
    if (!response) return;

    this.labels = response.sort((a, b) => a.title.localeCompare(b.title));
    this.filterResults();
  }

  onSearchInputChange(event: any) {
    this.searchText = event.detail.value || "";
    this.filterResults();
  }

  private filterResults() {
    if (!this.searchText) {
      this.results = this.labels;
      return;
    }

    this.results = this.labels.filter((label) =>
      label.title.includes(this.searchText),
    );
  }

  selectLabel(label: LabelSummary) {
    this.selectedLabel = label;
    this.searchText = "";
    this.results = this.labels;
  }

  labelTrackBy(index: number, label: LabelSummary) {
    return label.id;
  }
}
