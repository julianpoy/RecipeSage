import { Injectable, effect, inject } from "@angular/core";
import { ServerActionsService } from "./server-actions.service";
import type { RouterOutputs } from "./server-actions/actions-base";
import { EventName, EventService } from "./event.service";
import { UtilService } from "./util.service";

const CAPABILITY_RETRY_RATE = 5000;

const DEFAULT_CAPABILITIES: RouterOutputs["users"]["getMyCapabilities"] = {
  highResImages: false,
  multipleImages: false,
  expandablePreviews: false,
  assistantMoreMessages: false,
  moreUsageCredits: false,
  recipeVersionHistory: false,
};

@Injectable({
  providedIn: "root",
})
export class CapabilitiesService {
  private serverActionsService = inject(ServerActionsService);
  private events = inject(EventService);
  private utilService = inject(UtilService);

  retryTimeout?: ReturnType<typeof setTimeout>;

  capabilities: RouterOutputs["users"]["getMyCapabilities"] = {
    ...DEFAULT_CAPABILITIES,
  };

  private capabilitiesQuery =
    this.serverActionsService.users.getMyCapabilitiesAsSignal(
      {
        401: () => {},
      },
      {
        lazy: true,
      },
    );

  constructor() {
    effect(() => {
      const capabilities = this.capabilitiesQuery.value();
      if (!capabilities || !this.utilService.isLoggedIn()) return;
      this.applyCapabilities(capabilities);
    });

    this.events.subscribe(EventName.Auth, () => {
      this.capabilitiesQuery.reset();
      this.applyCapabilities({ ...DEFAULT_CAPABILITIES });
      this.updateCapabilities();
    });

    this.updateCapabilities();
  }

  retry() {
    if (this.retryTimeout) {
      clearTimeout(this.retryTimeout);
    }

    this.retryTimeout = setTimeout(() => {
      this.updateCapabilities();
    }, CAPABILITY_RETRY_RATE);
  }

  async updateCapabilities() {
    if (!this.utilService.isLoggedIn()) {
      this.capabilities = { ...DEFAULT_CAPABILITIES };
      this.events.publish(EventName.CapabilitiesUpdated);
      return;
    }

    await this.capabilitiesQuery.refresh();
    const capabilities = this.capabilitiesQuery.value();
    if (!capabilities) return this.retry();
    this.applyCapabilities(capabilities);
  }

  private applyCapabilities(
    capabilities: RouterOutputs["users"]["getMyCapabilities"],
  ) {
    if (this.capabilities === capabilities) return;
    this.capabilities = capabilities;
    this.events.publish(EventName.CapabilitiesUpdated);
  }
}
