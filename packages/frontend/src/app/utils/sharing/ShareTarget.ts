interface ShareTargetItem<T extends string> {
  type: T;
  id: string;
  title: string;
}

export type ShareTarget =
  | {
      type: "ALL_RECIPES";
    }
  | ShareTargetItem<"LABEL">
  | ShareTargetItem<"RECIPE">
  | ShareTargetItem<"SHOPPING_LIST">
  | ShareTargetItem<"MEAL_PLAN">;
