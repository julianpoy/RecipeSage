import { randomBytes } from "node:crypto";
import { prisma } from "@recipesage/prisma";
import { hashPrintToken } from "./hashPrintToken";
import type { PrintTokenScope } from "./PrintTokenScope";

const PRINT_TOKEN_VALIDITY_MS = 2 * 60 * 60 * 1000;

export const generatePrintToken = async (
  userId: string,
  scope: PrintTokenScope,
) => {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + PRINT_TOKEN_VALIDITY_MS);

  await prisma.printToken.create({
    data: {
      userId,
      tokenHash: hashPrintToken(token),
      resourceType: scope.resourceType,
      resourceId: scope.resourceId,
      expiresAt,
    },
  });

  return {
    token,
    expiresAt,
  };
};
