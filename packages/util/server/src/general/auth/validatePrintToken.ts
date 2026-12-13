import { prisma } from "@recipesage/prisma";
import { hashPrintToken } from "./hashPrintToken";
import type { PrintableResource } from "./PrintableResource";

export async function validatePrintToken(
  token: string,
  printableResource: PrintableResource,
) {
  const printToken = await prisma.printToken.findUnique({
    where: {
      tokenHash: hashPrintToken(token),
    },
    select: {
      userId: true,
      resourceType: true,
      resourceId: true,
      expiresAt: true,
    },
  });

  if (
    !printToken ||
    printToken.expiresAt < new Date() ||
    printToken.resourceType !== printableResource.resourceType ||
    printToken.resourceId !== printableResource.resourceId
  ) {
    return undefined;
  }

  return {
    userId: printToken.userId,
  };
}
