import { Injectable, inject } from "@angular/core";
import { ServerActionsService } from "./server-actions.service";
import { ErrorHandlers } from "./http-error-handler.service";
import { RouterInputs } from "./server-actions/actions-base";

export type PrintTokenResource = RouterInputs["users"]["createPrintToken"];

const PRINT_TOKEN_EXPIRY_MARGIN_MS = 60 * 1000;

@Injectable({
  providedIn: "root",
})
export class PrintTokenService {
  private serverActionsService = inject(ServerActionsService);

  private printTokensByResource = new Map<
    string,
    {
      token: string;
      expiresAt: Date;
    }
  >();

  private getResourceKey(resource: PrintTokenResource) {
    return `${resource.resourceType}:${resource.resourceId}`;
  }

  getValidPrintToken(resource: PrintTokenResource): string | undefined {
    const key = this.getResourceKey(resource);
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
    resource: PrintTokenResource,
    errorHandlers?: ErrorHandlers,
  ): Promise<string | undefined> {
    const validPrintToken = this.getValidPrintToken(resource);
    if (validPrintToken) return validPrintToken;

    const response = await this.serverActionsService.users.createPrintToken(
      resource,
      errorHandlers,
    );
    if (!response) return undefined;

    this.printTokensByResource.set(this.getResourceKey(resource), {
      token: response.token,
      expiresAt: response.expiresAt,
    });

    return response.token;
  }
}
