import type { PrintTokenResourceType } from "@recipesage/prisma";

export interface PrintTokenScope {
  resourceType: PrintTokenResourceType;
  resourceId: string;
}
