interface ShareableItemOfType<T extends string> {
  type: T;
  id: string;
  title: string;
}

export type ShareableContent =
  | {
      type: "ALL_RECIPES";
    }
  | ShareableItemOfType<"LABEL">
  | ShareableItemOfType<"RECIPE">
  | ShareableItemOfType<"SHOPPING_LIST">
  | ShareableItemOfType<"MEAL_PLAN">;
