import { Injectable, inject } from "@angular/core";
import type { SessionDTO } from "@recipesage/prisma";
import { EventName, EventService } from "./event.service";
import { LastRouteService } from "./last-route.service";
import { MessagingService } from "./messaging.service";
import { SwCommunicationService } from "./sw-communication.service";
import { WebsocketService } from "./websocket.service";
import { appIdbStorageManager } from "../utils/appIdbStorageManager";

@Injectable({
  providedIn: "root",
})
export class AuthSessionService {
  private events = inject(EventService);
  private lastRouteService = inject(LastRouteService);
  private messagingService = inject(MessagingService);
  private swCommunicationService = inject(SwCommunicationService);
  private websocketService = inject(WebsocketService);

  async startSession(session: SessionDTO): Promise<void> {
    localStorage.setItem("token", session.token);
    const lastUserId = await appIdbStorageManager.getLastSessionUserId();
    if (lastUserId !== session.userId) {
      await appIdbStorageManager.deleteAllData();
      this.lastRouteService.clear();
    }
    await appIdbStorageManager.setSession(session);
    this.swCommunicationService.triggerFullCacheSync();

    this.websocketService.triggerReconnect();

    if ("Notification" in window && Notification.permission === "granted") {
      this.messagingService.requestNotifications();
    }

    this.events.publish(EventName.Auth);
  }
}
