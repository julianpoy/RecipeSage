import { prisma } from "@recipesage/prisma";
import { hashPrintToken } from "./hashPrintToken";
import type { PrintTokenScope } from "./PrintTokenScope";

export async function validatePrintToken(
  token: string,
  scope: PrintTokenScope,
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
    printToken.resourceType !== scope.resourceType ||
    printToken.resourceId !== scope.resourceId
  ) {
    return undefined;
  }

  return {
    userId: printToken.userId,
  };
}
