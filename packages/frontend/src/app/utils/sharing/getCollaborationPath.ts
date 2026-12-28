import { RouteMap } from "../../services/util.service";
import type { Collaboration } from "./Collaboration";

export const getCollaborationPath = ({
  type,
  id,
}: Pick<Collaboration, "type" | "id">) =>
  type === "SHOPPING_LIST"
    ? RouteMap.ShoppingListPage.getPath(id)
    : RouteMap.MealPlanPage.getPath(id);
