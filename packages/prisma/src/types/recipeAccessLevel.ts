import { z } from "zod";

export const RECIPE_ACCESS_LEVELS = [
  "none",
  "viewer",
  "editor",
  "owner",
] as const;

export const recipeAccessLevelSchema = z.enum(RECIPE_ACCESS_LEVELS);

export type RecipeAccessLevel = (typeof RECIPE_ACCESS_LEVELS)[number];
