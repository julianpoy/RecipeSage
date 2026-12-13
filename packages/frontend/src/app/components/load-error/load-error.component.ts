import {
  Component,
  Output,
  EventEmitter,
  ChangeDetectionStrategy,
} from "@angular/core";
import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";
import { IonButton, IonIcon, IonLabel } from "@ionic/angular";
import { alertCircleOutline } from "ionicons/icons";
import { addIcons } from "ionicons";
import { NullStateComponent } from "../null-state/null-state.component";

@Component({
  standalone: true,
  selector: "load-error",
  templateUrl: "load-error.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    NullStateComponent,
    IonButton,
    IonIcon,
    IonLabel,
  ],
})
export class LoadErrorComponent {
  @Output() retry = new EventEmitter<void>();

  constructor() {
    addIcons({ alertCircleOutline });
  }
}
