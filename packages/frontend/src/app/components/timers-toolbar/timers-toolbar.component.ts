import {
  Component,
  DoCheck,
  OnDestroy,
  NgZone,
  ChangeDetectorRef,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import {
  ActionSheetController,
  IonIcon,
  ModalController,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";

import { KitchenTimer, TimerService } from "../../services/timer.service";
import { StartTimerComponent } from "../../modals/start-timer/start-timer.component";
import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";
import { timerOutline } from "ionicons/icons";
import { addIcons } from "ionicons";

const TICK_INTERVAL_MS = 1000;
const ADDED_SECONDS = 30;

@Component({
  standalone: true,
  selector: "timers-toolbar",
  templateUrl: "timers-toolbar.component.html",
  styleUrls: ["./timers-toolbar.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [...SHARED_UI_IMPORTS, IonIcon],
})
export class TimersToolbarComponent implements DoCheck, OnDestroy {
  private actionSheetCtrl = inject(ActionSheetController);
  private modalCtrl = inject(ModalController);
  private translate = inject(TranslateService);
  private ngZone = inject(NgZone);
  private changeDetectorRef = inject(ChangeDetectorRef);
  timerService = inject(TimerService);

  now = Date.now();
  private tickInterval?: ReturnType<typeof setInterval>;

  constructor() {
    addIcons({ timerOutline });
  }

  ngDoCheck() {
    this.now = Date.now();
    if (this.tickInterval || !this.hasRunningTimer()) return;

    this.ngZone.runOutsideAngular(() => {
      this.tickInterval = setInterval(() => this.tick(), TICK_INTERVAL_MS);
    });
  }

  ngOnDestroy() {
    this.stopTicking();
  }

  private tick() {
    this.now = Date.now();
    this.changeDetectorRef.detectChanges();
    if (!this.hasRunningTimer()) this.stopTicking();
  }

  private stopTicking() {
    clearInterval(this.tickInterval);
    this.tickInterval = undefined;
  }

  private hasRunningTimer() {
    return this.timerService.timers.some((timer) => !this.isFinished(timer));
  }

  isFinished(timer: KitchenTimer) {
    return this.timerService.getRemainingSeconds(timer, this.now) === 0;
  }

  formatRemaining(timer: KitchenTimer) {
    const remaining = this.timerService.getRemainingSeconds(timer, this.now);
    const hours = Math.floor(remaining / 3600);
    const minutes = Math.floor((remaining % 3600) / 60);
    const seconds = remaining % 60;

    const paddedSeconds = String(seconds).padStart(2, "0");
    if (!hours) return `${minutes}:${paddedSeconds}`;

    const paddedMinutes = String(minutes).padStart(2, "0");
    return `${hours}:${paddedMinutes}:${paddedSeconds}`;
  }

  async openActions(timer: KitchenTimer) {
    if (this.timerService.getRemainingSeconds(timer, Date.now()) === 0) {
      this.timerService.stopSound(timer);
    }

    const [addThirtySeconds, restart, stop, remove, cancel] = await Promise.all(
      [
        this.translate
          .get("components.timersToolbar.addThirtySeconds")
          .toPromise(),
        this.translate.get("components.timersToolbar.restart").toPromise(),
        this.translate.get("components.timersToolbar.stop").toPromise(),
        this.translate.get("components.timersToolbar.remove").toPromise(),
        this.translate.get("generic.cancel").toPromise(),
      ],
    );

    const actionSheet = await this.actionSheetCtrl.create({
      header: timer.label,
      buttons: [
        {
          text: addThirtySeconds,
          handler: () => {
            this.timerService.addTime(timer, ADDED_SECONDS);
          },
        },
        {
          text: restart,
          handler: () => {
            this.openRestart(timer);
          },
        },
        {
          text: this.isFinished(timer) ? remove : stop,
          role: "destructive",
          handler: () => {
            this.timerService.remove(timer);
          },
        },
        {
          text: cancel,
          role: "cancel",
        },
      ],
    });
    await actionSheet.present();
  }

  private async openRestart(timer: KitchenTimer) {
    const modal = await this.modalCtrl.create({
      component: StartTimerComponent,
      componentProps: {
        durationSeconds: timer.durationSeconds,
        recipeTitle: timer.recipeTitle,
        timerToReplace: timer,
      },
      cssClass: "startTimerModal",
    });
    await modal.present();
  }
}
