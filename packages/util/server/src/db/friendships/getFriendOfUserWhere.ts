import { Prisma } from "@recipesage/prisma";

export const getFriendOfUserWhere = (userId: string) =>
  ({
    outgoingFriendships: {
      some: {
        friendId: userId,
      },
    },
    incomingFriendships: {
      some: {
        userId,
      },
    },
  }) satisfies Prisma.UserWhereInput;
