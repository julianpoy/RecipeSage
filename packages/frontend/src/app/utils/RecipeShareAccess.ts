import type { RecipeShareTarget } from "./RecipeShareTarget";

export interface RecipeShareAccess {
  id: string;
  canEdit: boolean;
  target: RecipeShareTarget;
}
