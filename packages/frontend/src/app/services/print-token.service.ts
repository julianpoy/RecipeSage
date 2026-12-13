import { Injectable, inject } from "@angular/core";
import { ServerActionsService } from "./server-actions.service";
import { ErrorHandlers } from "./http-error-handler.service";
import { RouterInputs } from "./server-actions/actions-base";
import { EventName, EventService } from "./event.service";

export type PrintableResource = RouterInputs["users"]["createPrintToken"];

const PRINT_TOKEN_EXPIRY_MARGIN_MS = 60 * 1000;

@Injectable({
  providedIn: "root",
})
export class PrintTokenService {
  private serverActionsService = inject(ServerActionsService);
  private events = inject(EventService);

  private printTokensByResource = new Map<
    string,
    {
      token: string;
      expiresAt: Date;
    }
  >();

  constructor() {
    this.events.subscribe(EventName.Auth, () => {
      this.printTokensByResource.clear();
    });
  }

  private getResourceKey(printableResource: PrintableResource) {
    return `${printableResource.resourceType}:${printableResource.resourceId}`;
  }

  getValidPrintToken(printableResource: PrintableResource): string | undefined {
    const key = this.getResourceKey(printableResource);
    const printToken = this.printTokensByResource.get(key);
    if (!printToken) return undefined;

    const msUntilExpiry = printToken.expiresAt.getTime() - Date.now();
    if (msUntilExpiry < PRINT_TOKEN_EXPIRY_MARGIN_MS) {
      this.printTokensByResource.delete(key);
      return undefined;
    }

    return printToken.token;
  }

  async fetchPrintToken(
    printableResource: PrintableResource,
    errorHandlers?: ErrorHandlers,
  ): Promise<string | undefined> {
    const validPrintToken = this.getValidPrintToken(printableResource);
    if (validPrintToken) return validPrintToken;

    const response = await this.serverActionsService.users.createPrintToken(
      printableResource,
      errorHandlers,
    );
    if (!response) return undefined;

    this.printTokensByResource.set(this.getResourceKey(printableResource), {
      token: response.token,
      expiresAt: response.expiresAt,
    });

    return response.token;
  }
}
