import {
  Component,
  Input,
  OnInit,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import {
  ModalController,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonItem,
  IonButtons,
  IonButton,
  IonIcon,
  IonList,
  IonItemGroup,
  IonNote,
  IonInput,
  IonFooter,
  IonPicker,
  IonPickerColumn,
  IonPickerColumnOption,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";
import { TimerService } from "../../services/timer.service";
import { closeOutline } from "ionicons/icons";
import { addIcons } from "ionicons";

const MAX_HOURS = 99;

const createOptions = (maxValue: number) =>
  Array.from({ length: maxValue + 1 }, (_, value) => value);

@Component({
  standalone: true,
  selector: "start-timer",
  templateUrl: "start-timer.component.html",
  styleUrls: ["start-timer.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonItem,
    IonButtons,
    IonButton,
    IonIcon,
    IonList,
    IonItemGroup,
    IonNote,
    IonInput,
    IonFooter,
    IonPicker,
    IonPickerColumn,
    IonPickerColumnOption,
  ],
})
export class StartTimerComponent implements OnInit {
  private modalCtrl = inject(ModalController);
  private timerService = inject(TimerService);
  private translate = inject(TranslateService);

  @Input() durationSeconds = 0;
  @Input() stepNumber?: number;
  @Input() recipeTitle?: string;

  hourOptions = createOptions(MAX_HOURS);
  minuteOptions = createOptions(59);
  secondOptions = createOptions(59);

  label = "";
  hours = 0;
  minutes = 0;
  seconds = 0;
  starting = false;

  constructor() {
    addIcons({ closeOutline });
  }

  async ngOnInit() {
    this.hours = Math.min(MAX_HOURS, Math.floor(this.durationSeconds / 3600));
    this.minutes = Math.floor((this.durationSeconds % 3600) / 60);
    this.seconds = this.durationSeconds % 60;

    if (this.stepNumber !== undefined && this.recipeTitle) {
      this.label = await this.translate
        .get("components.startTimer.stepLabel", {
          step: this.stepNumber,
          recipeTitle: this.recipeTitle,
        })
        .toPromise();
    } else {
      this.label = this.recipeTitle ?? "";
    }
  }

  get totalSeconds() {
    return this.hours * 3600 + this.minutes * 60 + this.seconds;
  }

  setHours(value: string | number | undefined) {
    this.hours = Number(value) || 0;
  }

  setMinutes(value: string | number | undefined) {
    this.minutes = Number(value) || 0;
  }

  setSeconds(value: string | number | undefined) {
    this.seconds = Number(value) || 0;
  }

  close() {
    this.modalCtrl.dismiss();
  }

  async start() {
    if (this.totalSeconds <= 0 || this.starting) return;
    this.starting = true;

    const label =
      this.label.trim() ||
      (await this.translate
        .get("components.startTimer.defaultLabel")
        .toPromise());

    const started = await this.timerService.start({
      label,
      durationSeconds: this.totalSeconds,
      recipeTitle: this.recipeTitle,
    });
    if (!started) {
      this.starting = false;
      return;
    }

    await this.modalCtrl.dismiss();
  }
}
