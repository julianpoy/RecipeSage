import type { ShoppingListOrMealPlan } from "./ShoppingListOrMealPlan";

export type ShoppingListOrMealPlanReference = Pick<
  ShoppingListOrMealPlan,
  "type" | "id" | "title"
>;
