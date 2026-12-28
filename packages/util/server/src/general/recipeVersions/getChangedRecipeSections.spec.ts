import { describe, it, expect } from "vitest";
import { getChangedRecipeSections } from "./getChangedRecipeSections";

const content = {
  title: "Soup",
  description: "",
  yield: "",
  activeTime: "",
  totalTime: "",
  source: "",
  url: "",
  notes: "",
  ingredients: "salt &amp; pepper",
  instructions: "",
  nutritionServingSize: null,
  nutritionCalories: null,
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
  imageIds: ["a", "b"],
};

describe("getChangedRecipeSections", () => {
  it("returns nothing for equal content", () => {
    expect(getChangedRecipeSections(content, { ...content })).toEqual([]);
  });

  it("returns every section that changed", () => {
    expect(
      getChangedRecipeSections(content, {
        ...content,
        title: "Stew",
        instructions: "Boil",
        nutritionCalories: 100,
      }),
    ).toEqual(["TITLE", "INSTRUCTIONS", "NUTRITION"]);
  });

  it("detects a nutrition value that changed from empty to zero", () => {
    expect(
      getChangedRecipeSections(content, { ...content, nutritionSodium: 0 }),
    ).toEqual(["NUTRITION"]);
  });

  it("detects reordered images", () => {
    expect(
      getChangedRecipeSections(content, {
        ...content,
        imageIds: ["b", "a"],
      }),
    ).toEqual(["IMAGES"]);
  });

  it("ignores differences the user cannot see", () => {
    expect(
      getChangedRecipeSections(content, {
        ...content,
        ingredients: "salt & pepper",
        nutritionOtherDetails: "",
      }),
    ).toEqual([]);
  });
});
