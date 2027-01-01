import { describe, it, expect } from "vitest";
import { recipeFactory } from "../factories";
import type { RecipeWithImageIds } from "../../db/recipes/getRecipeWithImageIds";
import { hasRecipeContentChanged } from "./hasRecipeContentChanged";

const before: RecipeWithImageIds = {
  id: "recipe",
  fromUserId: null,
  indexedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  syncUpdatedAt: new Date(),
  nutritionServingSize: null,
  nutritionCalories: 100,
  nutritionTotalFat: null,
  nutritionSaturatedFat: null,
  nutritionTransFat: null,
  nutritionPolyunsaturatedFat: null,
  nutritionMonounsaturatedFat: null,
  nutritionCholesterol: null,
  nutritionSodium: null,
  nutritionTotalCarbs: null,
  nutritionDietaryFiber: null,
  nutritionTotalSugars: null,
  nutritionAddedSugars: null,
  nutritionProtein: null,
  nutritionVitaminD: null,
  nutritionCalcium: null,
  nutritionIron: null,
  nutritionPotassium: null,
  nutritionOtherDetails: null,
  ...recipeFactory("user"),
  ingredients: "Salt & <b>pepper</b>",
  imageIds: ["first", "second"],
};

describe("hasRecipeContentChanged", () => {
  it("ignores fields that are missing or have the same value", () => {
    expect(hasRecipeContentChanged(before, {})).toEqual(false);
    expect(
      hasRecipeContentChanged(
        before,
        { title: before.title, nutritionCalories: 100, notes: undefined },
        ["first", "second"],
      ),
    ).toEqual(false);
  });

  it("treats an empty text and no value as the same", () => {
    expect(
      hasRecipeContentChanged(before, { nutritionServingSize: "" }),
    ).toEqual(false);
  });

  it("treats text without the HTML that readers never see as the same", () => {
    expect(
      hasRecipeContentChanged(before, { ingredients: "Salt & pepper" }),
    ).toEqual(false);
  });

  it("notices changed text, numbers and cleared values", () => {
    expect(hasRecipeContentChanged(before, { title: "Other" })).toEqual(true);
    expect(hasRecipeContentChanged(before, { nutritionCalories: 0 })).toEqual(
      true,
    );
    expect(
      hasRecipeContentChanged(before, { nutritionCalories: null }),
    ).toEqual(true);
  });

  it("notices added, removed and reordered images", () => {
    for (const imageIds of [
      ["first", "second", "third"],
      ["first"],
      ["second", "first"],
    ]) {
      expect(hasRecipeContentChanged(before, {}, imageIds)).toEqual(true);
    }
  });
});
