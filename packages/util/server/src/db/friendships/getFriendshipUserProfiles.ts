import {
  prisma,
  PrismaTransactionClient,
  UserPublic,
  userPublic,
} from "@recipesage/prisma";
import { getFriendshipUserIds } from "./getFriendshipUserIds";

/**
 * Use to get list of users in each of the 3 possible states of friendship given a userId.
 * Note: Use getFriendshipUserIds for better performance if user profiles themselves are not needed.
 */
export const getFriendshipUserProfiles = async (
  userId: string,
  tx: PrismaTransactionClient = prisma,
): Promise<{
  outgoingRequests: UserPublic[];
  incomingRequests: UserPublic[];
  friends: UserPublic[];
}> => {
  const friendshipUserIds = await getFriendshipUserIds(userId, tx);

  const knownUserPublicProfiles = await tx.user.findMany({
    where: {
      id: {
        in: [
          friendshipUserIds.friends,
          friendshipUserIds.incomingRequests,
          friendshipUserIds.outgoingRequests,
        ].flat(),
      },
    },
    ...userPublic,
  });
  const knownUserPublicProfilesMap = new Map(
    knownUserPublicProfiles.map((el) => [el.id, el]),
  );

  const mapIdToProfile = (el: string) => {
    const profile = knownUserPublicProfilesMap.get(el);
    if (!profile) throw new Error("Friendships changed during lookup");
    return profile;
  };

  const friendshipUsersPublic = {
    friends: friendshipUserIds.friends.map(mapIdToProfile),
    incomingRequests: friendshipUserIds.incomingRequests.map(mapIdToProfile),
    outgoingRequests: friendshipUserIds.outgoingRequests.map(mapIdToProfile),
  };

  return friendshipUsersPublic;
};
