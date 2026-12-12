import { createHash } from "node:crypto";

export const hashPrintToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");
