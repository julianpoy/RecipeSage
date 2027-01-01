import { RouteMap } from "../../services/util.service";
import type { ShoppingListOrMealPlan } from "./ShoppingListOrMealPlan";

export const getShoppingListOrMealPlanPath = ({
  type,
  id,
}: Pick<ShoppingListOrMealPlan, "type" | "id">) =>
  type === "SHOPPING_LIST"
    ? RouteMap.ShoppingListPage.getPath(id)
    : RouteMap.MealPlanPage.getPath(id);
