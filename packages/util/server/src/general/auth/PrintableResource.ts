import type { PrintTokenResourceType } from "@recipesage/prisma";

export interface PrintableResource {
  resourceType: PrintTokenResourceType;
  resourceId: string;
}
