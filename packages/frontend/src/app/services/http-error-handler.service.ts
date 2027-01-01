import { Injectable, inject } from "@angular/core";
import { ModalController, AlertController } from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import type { AppRouter } from "@recipesage/trpc";
import { TRPCClientError } from "@trpc/client";
import { AxiosError } from "axios";
import * as Sentry from "@sentry/browser";

import { AuthPage } from "../pages/auth/auth.page";
import { IS_SELFHOST } from "../../environments/environment";
import { appIdbStorageManager } from "../utils/appIdbStorageManager";
import { EventName, EventService } from "./event.service";
import { RouteMap } from "./util.service";

export interface ErrorHandlers {
  [code: string]: (error: Error) => any;
}

const TRANSPORT_FAILURE_STATUS_CODE = 0;
const UNKNOWN_FAILURE_STATUS_CODE = 500;

@Injectable({
  providedIn: "root",
})
export class HttpErrorHandlerService {
  private modalCtrl = inject(ModalController);
  private alertCtrl = inject(AlertController);
  private translate = inject(TranslateService);
  private events = inject(EventService);

  isAuthOpen: boolean = false; // Track auth modal so we don't open multiple stacks
  defaultErrorHandlers: Record<number, (error: Error) => void> = {
    0: () => this.presentAlert("generic.error", "errors.offline"),
    401: () => this.promptForAuth(),
    404: () =>
      this.presentAlert(
        "errors.resourceNotFound",
        "errors.resourceNotFound.message",
      ),
    420: () => this.presentCreditLimitNotice(),
    429: (error) => {
      // A little brittle, but tRPC doesn't support custom error codes for 420
      if (error.message === "Daily credit limit reached") {
        this.presentCreditLimitNotice();
      } else {
        this.presentUnexpectedError(error, 429);
      }
    },
    500: (error) => this.presentUnexpectedError(error, 500),
  };
  isErrorAlertOpen = false;
  private isServerAlertOpen = false;

  presentUnexpectedError(error: Error, statusCode: number) {
    Sentry.captureException(error, {
      extra: {
        statusCode,
      },
    });

    this.presentAlert(
      "generic.error",
      IS_SELFHOST ? "errors.unexpected.selfhost" : "errors.unexpected",
    );
  }

  private isOnPasswordRecoveryPage() {
    return [RouteMap.ForgotPasswordPage, RouteMap.ResetPasswordPage].some(
      (page) => window.location.pathname.endsWith(page.getPath()),
    );
  }

  private async clearExpiredSession() {
    if (!localStorage.getItem("token")) return;

    localStorage.removeItem("token");
    await appIdbStorageManager.removeSession();
    this.events.publish(EventName.Auth);
  }

  async promptForAuth() {
    if (this.isOnPasswordRecoveryPage()) {
      await this.clearExpiredSession();
      return;
    }

    if (this.isAuthOpen) return;
    this.isAuthOpen = true;

    const modal = await this.modalCtrl.create({
      component: AuthPage,
      backdropDismiss: false,
    });

    await modal.present();

    await modal.onDidDismiss();

    this.isAuthOpen = false;

    window.location.reload();
  }

  async presentCreditLimitNotice() {
    if (this.isErrorAlertOpen) return;
    this.isErrorAlertOpen = true;

    try {
      const header = await this.translate
        .get("errors.creditsLimitReached.title")
        .toPromise();
      const message = await this.translate
        .get("errors.creditsLimitReached")
        .toPromise();
      const moreInfo = await this.translate.get("generic.moreInfo").toPromise();
      const close = await this.translate.get("generic.close").toPromise();

      const toast = await this.alertCtrl.create({
        header,
        message,
        cssClass: "alert-preline",
        buttons: [
          {
            text: moreInfo,
            handler: () => {
              window.open(
                "https://docs.recipesage.com/docs/tutorials/contributing/#usage-limits",
                "_blank",
                'rel="noopener"',
              );
            },
          },
          {
            text: close,
            role: "cancel",
          },
        ],
      });

      await toast.present();
      await toast.onDidDismiss();
      this.isErrorAlertOpen = false;
    } catch (e) {
      this.isErrorAlertOpen = false;
      throw e;
    }
  }

  private async presentServerAlert({
    header,
    message,
  }: {
    header: string;
    message: string;
  }) {
    if (this.isServerAlertOpen) return;
    this.isServerAlertOpen = true;

    try {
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

      await alert.present();
      await alert.onDidDismiss();
    } finally {
      this.isServerAlertOpen = false;
    }
  }

  async presentAlert(headerKey: string, messageKey: string) {
    if (this.isErrorAlertOpen) return;
    this.isErrorAlertOpen = true;

    try {
      const header = await this.translate.get(headerKey).toPromise();
      const message = await this.translate.get(messageKey).toPromise();
      const reload = await this.translate.get("generic.reload").toPromise();
      const ignore = await this.translate.get("generic.ignore").toPromise();

      const toast = await this.alertCtrl.create({
        header,
        message,
        buttons: [
          {
            text: ignore,
            cssClass: "alertDanger",
          },
          {
            text: reload,
            handler: () => {
              window.location.reload();
            },
          },
        ],
      });

      await toast.present();
      await toast.onDidDismiss();
      this.isErrorAlertOpen = false;
    } catch (e) {
      this.isErrorAlertOpen = false;
      throw e;
    }
  }

  _handleError(
    statusCode: number,
    error: Error,
    errorHandlers?: ErrorHandlers,
  ) {
    // Use provided error handlers first
    if (errorHandlers?.[statusCode]) {
      errorHandlers[statusCode](error);
      return;
    }

    // Use provided catchall if passed
    if (errorHandlers?.["*"]) {
      errorHandlers["*"](error);
      return;
    }

    // Fallback to default error handlers to present more friendly messages
    const defaultErrorHandler = this.defaultErrorHandlers[statusCode];
    if (defaultErrorHandler) {
      console.warn(error);
      defaultErrorHandler(error);
      return;
    }

    // All other errors use 500 by default for generic (unexpected) error
    console.error(error);
    this.presentUnexpectedError(error, statusCode);
  }

  handleError(error: unknown, errorHandlers?: ErrorHandlers) {
    // Rethrow all non-http errors
    if (!(error instanceof Error) || !("response" in error)) {
      throw error;
    }

    // Error has been confirmed to have response property, treat as AxiosError
    const axiosError = error as AxiosError;
    const statusCode = axiosError.response?.status ?? 0;

    this._handleError(statusCode, error, errorHandlers);
  }

  private inferTransportFailureStatusCode(
    error: TRPCClientError<AppRouter>,
  ): number {
    if (!navigator.onLine) return TRANSPORT_FAILURE_STATUS_CODE;

    return error.cause instanceof TypeError
      ? TRANSPORT_FAILURE_STATUS_CODE
      : UNKNOWN_FAILURE_STATUS_CODE;
  }

  handleTrpcError(
    error: TRPCClientError<AppRouter>,
    errorHandlers?: ErrorHandlers,
  ) {
    if (error.data?.alert) {
      this.presentServerAlert(error.data.alert);
      return;
    }

    const statusCode =
      error.data?.httpStatus ?? this.inferTransportFailureStatusCode(error);

    this._handleError(statusCode, error, errorHandlers);
  }
}
