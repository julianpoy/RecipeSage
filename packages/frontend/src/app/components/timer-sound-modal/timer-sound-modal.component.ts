import {
  ChangeDetectionStrategy,
  Component,
  Input,
  OnDestroy,
  inject,
} from "@angular/core";
import * as Sentry from "@sentry/browser";
import { ModalController } from "@ionic/angular";
import { TimerSoundOptions } from "@recipesage/util/shared";
import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";
import { createTimerAudio } from "../../utils/createTimerAudio";
import { timerSounds } from "../../utils/timerSounds";
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonList,
  IonRadioGroup,
  IonItem,
  IonRadio,
  IonFooter,
  IonButton,
  IonIcon,
  IonLabel,
} from "@ionic/angular";
import { play, stop } from "ionicons/icons";
import { addIcons } from "ionicons";

const PREVIEW_SECONDS = 4;

@Component({
  standalone: true,
  selector: "timer-sound-modal",
  templateUrl: "timer-sound-modal.component.html",
  styleUrls: ["./timer-sound-modal.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonList,
    IonRadioGroup,
    IonItem,
    IonRadio,
    IonFooter,
    IonButton,
    IonIcon,
    IonLabel,
  ],
})
export class TimerSoundModalComponent implements OnDestroy {
  private modalCtrl = inject(ModalController);

  @Input() timerSound = TimerSoundOptions.Marimba;

  timerSounds = timerSounds;
  timerSoundOptions = Object.values(TimerSoundOptions);
  playingSound?: TimerSoundOptions;
  private previewAudio?: HTMLAudioElement;

  constructor() {
    addIcons({ play, stop });
  }

  ngOnDestroy() {
    this.stopPreview();
  }

  playPreview(sound: TimerSoundOptions) {
    this.stopPreview();

    const audio = createTimerAudio(timerSounds[sound].fileName);
    this.previewAudio = audio;
    this.playingSound = sound;

    audio.addEventListener("timeupdate", () => {
      if (this.previewAudio !== audio) return;
      if (audio.currentTime >= PREVIEW_SECONDS) this.stopPreview();
    });
    audio.play().catch((e) => {
      if (this.previewAudio !== audio) return;
      this.stopPreview();
      Sentry.captureException(e);
    });
  }

  stopPreview() {
    this.previewAudio?.pause();
    this.previewAudio = undefined;
    this.playingSound = undefined;
  }

  cancel() {
    this.modalCtrl.dismiss();
  }

  save() {
    this.modalCtrl.dismiss({
      timerSound: this.timerSound,
    });
  }
}
