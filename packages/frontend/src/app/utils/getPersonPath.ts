import type { UserPublic } from "@recipesage/prisma";
import { RouteMap } from "../services/util.service";

export const getPersonPath = (
  user: Pick<UserPublic, "id" | "handle" | "enableProfile">,
) =>
  RouteMap.ProfilePage.getPath(
    user.enableProfile && user.handle ? `@${user.handle}` : user.id,
  );
