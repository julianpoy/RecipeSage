import type { z } from "zod";
import type { updateRecipeInputSchema } from "./updateRecipeInputSchema";

const TWO_DAYS_IN_MS = 2 * 24 * 60 * 60 * 1000;

// TODO(old-apps): Remove together with updateRecipe
export const isMarkedAsMadeTodayInOlderApp = (
  input: z.infer<typeof updateRecipeInputSchema>,
): boolean => {
  if (!input.lastMadeAt || input.linkedRecipeIds) return false;

  const hasNutrition = Object.entries(input).some(
    ([key, value]) => key.startsWith("nutrition") && value !== undefined,
  );
  const isAboutToday =
    Math.abs(Date.now() - new Date(input.lastMadeAt).getTime()) <
    TWO_DAYS_IN_MS;

  return isAboutToday && !hasNutrition;
};
