import { describe, it, expect } from "vitest";
import { applyPersonalRecipeDetails } from "./applyPersonalRecipeDetails";

const lastMadeAt = new Date("2026-01-01");
const recipe = {
  title: "Soup",
  recipePersonalDetails: [
    { userId: "owner", rating: 5, lastMadeAt },
    { userId: "friend", rating: 2, lastMadeAt: null },
  ],
  recipeLabels: [
    { label: { userId: "owner", title: "dinner" } },
    { label: { userId: "friend", title: "quick" } },
  ],
};

describe("applyPersonalRecipeDetails", () => {
  it("returns the labels, rating and last made date of the given user", () => {
    expect(applyPersonalRecipeDetails(recipe, "owner")).toEqual({
      title: "Soup",
      rating: 5,
      lastMadeAt,
      recipeLabels: [{ label: { userId: "owner", title: "dinner" } }],
    });
    expect(applyPersonalRecipeDetails(recipe, "friend")).toEqual({
      title: "Soup",
      rating: 2,
      lastMadeAt: null,
      recipeLabels: [{ label: { userId: "friend", title: "quick" } }],
    });
  });

  it("returns nothing personal for a stranger or a visitor", () => {
    for (const userId of ["stranger", undefined]) {
      expect(applyPersonalRecipeDetails(recipe, userId)).toEqual({
        title: "Soup",
        rating: null,
        lastMadeAt: null,
        recipeLabels: [],
      });
    }
  });
});
