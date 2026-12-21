import {
  Component,
  HostListener,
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
import { KitchenTimer, TimerService } from "../../services/timer.service";
import { USE_IOS_MODE } from "../../utils/useIOSMode";
import { backspaceOutline, closeOutline } from "ionicons/icons";
import { addIcons } from "ionicons";

const MAX_HOURS = 99;
const MAX_DIGITS = 6;
const MAX_TOTAL_SECONDS = MAX_HOURS * 3600 + 59 * 60 + 59;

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
  @Input() timerToReplace?: KitchenTimer;

  hourOptions = createOptions(MAX_HOURS);
  minuteOptions = createOptions(59);
  secondOptions = createOptions(59);

  useWheels = USE_IOS_MODE;
  presetMinuteOptions = [1, 5, 10, 30];
  keypadOptions = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0"];
  displayParts = [
    { labelKey: "components.startTimer.hours", digitIndexes: [0, 1] },
    { labelKey: "components.startTimer.minutes", digitIndexes: [2, 3] },
    { labelKey: "components.startTimer.seconds", digitIndexes: [4, 5] },
  ];
  private replaceDigitsOnInput = false;

  label = "";
  hours = 0;
  minutes = 0;
  seconds = 0;
  starting = false;

  constructor() {
    addIcons({ backspaceOutline, closeOutline });
  }

  async ngOnInit() {
    this.hours = Math.min(MAX_HOURS, Math.floor(this.durationSeconds / 3600));
    this.minutes = Math.floor((this.durationSeconds % 3600) / 60);
    this.seconds = this.durationSeconds % 60;
    this.replaceDigitsOnInput = this.totalSeconds > 0;

    if (this.timerToReplace) {
      this.label = this.timerToReplace.label;
    } else if (this.stepNumber !== undefined && this.recipeTitle) {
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

  private get digits() {
    return [this.hours, this.minutes, this.seconds]
      .map((value) => String(value).padStart(2, "0"))
      .join("");
  }

  private get enteredDigits() {
    return this.digits.replace(/^0+/, "");
  }

  getDigit(index: number) {
    return this.digits[index];
  }

  isDigitEntered(index: number) {
    return index >= MAX_DIGITS - this.enteredDigits.length;
  }

  private setDigits(digits: string) {
    const paddedDigits = digits.padStart(MAX_DIGITS, "0");
    this.hours = Number(paddedDigits.slice(0, 2));
    this.minutes = Number(paddedDigits.slice(2, 4));
    this.seconds = Number(paddedDigits.slice(4, 6));
  }

  typeDigits(digits: string) {
    const currentDigits = this.replaceDigitsOnInput ? "" : this.enteredDigits;
    this.replaceDigitsOnInput = false;

    const nextDigits = (currentDigits + digits).replace(/^0+/, "");
    if (nextDigits.length > MAX_DIGITS) return;
    this.setDigits(nextDigits);
  }

  deleteDigit() {
    this.replaceDigitsOnInput = false;
    this.setDigits(this.enteredDigits.slice(0, -1));
  }

  addMinutes(minutes: number) {
    this.replaceDigitsOnInput = false;

    const totalSeconds = Math.min(
      MAX_TOTAL_SECONDS,
      this.totalSeconds + minutes * 60,
    );
    this.hours = Math.floor(totalSeconds / 3600);
    this.minutes = Math.floor((totalSeconds % 3600) / 60);
    this.seconds = totalSeconds % 60;
  }

  @HostListener("document:keydown", ["$event"])
  onKeyDown(event: KeyboardEvent) {
    if (this.useWheels || event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target instanceof Element ? event.target : null;
    if (
      target?.closest(
        "input, textarea, ion-input, ion-alert, ion-action-sheet, ion-popover",
      )
    ) {
      return;
    }

    if (/^[0-9]$/.test(event.key)) {
      this.typeDigits(event.key);
    } else if (event.key === "Backspace") {
      this.deleteDigit();
    } else if (
      event.key === "Enter" &&
      !target?.closest("button, ion-button")
    ) {
      this.start();
    } else {
      return;
    }
    event.preventDefault();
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

    if (this.timerToReplace) {
      await this.timerService.remove(this.timerToReplace);
    }

    await this.modalCtrl.dismiss();
  }
}
