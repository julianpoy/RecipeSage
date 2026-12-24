import type { UserPublic } from "@recipesage/prisma";

export interface Collaboration {
  type: "SHOPPING_LIST" | "MEAL_PLAN";
  id: string;
  title: string;
  ownerUser: UserPublic;
  collaboratorUsers: UserPublic[];
  isMine: boolean;
}
