import type { UserPublic } from "@recipesage/prisma";

export interface UserToShareWith {
  user: UserPublic;
  status: "friend" | "requestSent" | "requestReceived";
}
