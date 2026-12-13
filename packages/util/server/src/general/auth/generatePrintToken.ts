import { randomBytes } from "node:crypto";
import { prisma } from "@recipesage/prisma";
import { hashPrintToken } from "./hashPrintToken";
import type { PrintableResource } from "./PrintableResource";

const PRINT_TOKEN_VALIDITY_MS = 2 * 60 * 60 * 1000;

export const generatePrintToken = async (
  userId: string,
  printableResource: PrintableResource,
) => {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + PRINT_TOKEN_VALIDITY_MS);

  await prisma.printToken.create({
    data: {
      userId,
      tokenHash: hashPrintToken(token),
      resourceType: printableResource.resourceType,
      resourceId: printableResource.resourceId,
      expiresAt,
    },
  });

  return {
    token,
    expiresAt,
  };
};
