import type { UserPublic } from "@recipesage/prisma";

export interface ShareRecipientOption {
  user: UserPublic;
  status: "friend" | "requestSent" | "requestReceived";
}
