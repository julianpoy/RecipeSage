import type { UserPublic } from "@recipesage/prisma";

export interface SharePerson {
  user: UserPublic;
  status: "friend" | "requestSent" | "incoming";
}
