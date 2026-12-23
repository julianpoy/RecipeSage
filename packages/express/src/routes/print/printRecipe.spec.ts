import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import path from "path";
import request from "supertest";

const recipeFindUniqueMock = vi.fn();
const validateSessionMock = vi.fn();
const validatePrintTokenMock = vi.fn();

vi.mock("@recipesage/prisma", () => ({
  prisma: {
    recipe: {
      findUnique: (...args: unknown[]) => recipeFindUniqueMock(...args),
    },
  },
  recipeSummary: {},
  PrintTokenResourceType: {
    RECIPE: "RECIPE",
    MEAL_PLAN: "MEAL_PLAN",
    SHOPPING_LIST: "SHOPPING_LIST",
  },
}));

vi.mock("@recipesage/util/server/db", () => ({
  keepOwnerRecipeLabels: <T>(recipe: T) => recipe,
  getSharedRecipeIds: async () => new Set(),
  getRecipePersonalDetailsById: async () => new Map(),
}));

vi.mock("@recipesage/util/server/general", () => ({
  validateSession: (...args: unknown[]) => validateSessionMock(...args),
  extendSession: vi.fn(),
  validatePrintToken: (...args: unknown[]) => validatePrintTokenMock(...args),
  RateLimitTier: {},
  config: {
    appUi: {
      baseUrl: "https://recipesage.example",
    },
  },
  getAppUrl: (path: string) => `https://recipesage.example/app${path}`,
  getRequestLanguage: () => "en-us",
  formatDateUTC: (date: Date) => date.toISOString().slice(0, 10),
  formatDateUTCLocalized: (dateStr: string) => dateStr,
  getNutritionDisplayRows: async () => [],
  sanitizeRemoveHtmlFromString: (input: string) => input,
  sortRecipeImages: <T>(recipe: T) => recipe,
  translate: async (_language: string, key: string) => key,
}));

const buildApp = async () => {
  const { printRouter } = await import("./index");
  const app = express();
  app.set("views", path.resolve(__dirname, "../../../../backend/src/views"));
  app.set("view engine", "pug");
  app.use("/print", printRouter);
  return app;
};

const recipe = {
  id: "recipe-id",
  userId: "owner-id",
  title: "Test Recipe",
  description: "",
  yield: "",
  activeTime: "",
  totalTime: "",
  source: "",
  url: "",
  ingredients: "1 cup flour",
  instructions: "Mix",
  notes: "",
  rating: null,
  lastMadeAt: new Date("2026-09-10T00:00:00.000Z"),
  nutritionServingSize: null,
  nutritionOtherDetails: null,
  recipeImages: [],
  recipeLabels: [
    {
      label: {
        title: "Owner Label",
      },
    },
  ],
  recipeLinks: [
    {
      id: "link-id",
      linkedRecipe: {
        id: "linked-recipe-id",
        title: "Linked Recipe",
      },
    },
  ],
};

describe("GET /print/recipe/:recipeId", () => {
  beforeEach(() => {
    recipeFindUniqueMock.mockReset();
    recipeFindUniqueMock.mockResolvedValue(recipe);
    validateSessionMock.mockReset();
    validateSessionMock.mockResolvedValue(undefined);
    validatePrintTokenMock.mockReset();
    validatePrintTokenMock.mockResolvedValue(undefined);
  });

  it("does not show the last made date unless it is enabled", async () => {
    const app = await buildApp();
    const response = await request(app)
      .get("/print/recipe/recipe-id")
      .query({ version: "1", today: "2026-09-18" });

    expect(response.status).toBe(200);
    expect(response.text).not.toContain("2026-09-10");
  });

  it("shows the last made date when it is enabled", async () => {
    const app = await buildApp();
    const response = await request(app)
      .get("/print/recipe/recipe-id")
      .query({ version: "1", today: "2026-09-18", showLastMade: "true" });

    expect(response.status).toBe(200);
    expect(response.text).toContain("2026-09-10");
  });

  it("shows linked recipes by default", async () => {
    const app = await buildApp();
    const response = await request(app)
      .get("/print/recipe/recipe-id")
      .query({ version: "1" });

    expect(response.status).toBe(200);
    expect(response.text).toContain("Linked Recipe");
    expect(response.text).toContain(
      "https://recipesage.example/app/recipe/linked-recipe-id",
    );
  });

  it("does not show linked recipes when they are hidden", async () => {
    const app = await buildApp();
    const response = await request(app)
      .get("/print/recipe/recipe-id")
      .query({ version: "1", hideLinkedRecipes: "true" });

    expect(response.status).toBe(200);
    expect(response.text).not.toContain("Linked Recipe");
  });

  describe("authentication", () => {
    it("checks the print token against this recipe", async () => {
      validatePrintTokenMock.mockResolvedValue({ userId: "owner-id" });

      const app = await buildApp();
      await request(app)
        .get("/print/recipe/recipe-id")
        .query({ version: "1", printToken: "print-token" });

      expect(validatePrintTokenMock).toHaveBeenCalledWith("print-token", {
        resourceType: "RECIPE",
        resourceId: "recipe-id",
      });
    });

    it("shows the labels to the owner when opened with the owner's print token", async () => {
      validatePrintTokenMock.mockResolvedValue({ userId: "owner-id" });

      const app = await buildApp();
      const response = await request(app)
        .get("/print/recipe/recipe-id")
        .query({ version: "1", printToken: "print-token" });

      expect(response.status).toBe(200);
      expect(response.text).toContain("Owner Label");
    });

    it("does not show the labels when opened with the print token of another user", async () => {
      validatePrintTokenMock.mockResolvedValue({ userId: "other-user-id" });

      const app = await buildApp();
      const response = await request(app)
        .get("/print/recipe/recipe-id")
        .query({ version: "1", printToken: "print-token" });

      expect(response.status).toBe(200);
      expect(response.text).not.toContain("Owner Label");
    });

    it("prints without the labels when the print token is not valid", async () => {
      const app = await buildApp();
      const response = await request(app)
        .get("/print/recipe/recipe-id")
        .query({ version: "1", printToken: "print-token" });

      expect(response.status).toBe(200);
      expect(response.text).toContain("Test Recipe");
      expect(response.text).not.toContain("Owner Label");
    });

    it("prints without the labels when no token is passed", async () => {
      const app = await buildApp();
      const response = await request(app)
        .get("/print/recipe/recipe-id")
        .query({ version: "1" });

      expect(response.status).toBe(200);
      expect(response.text).toContain("Test Recipe");
      expect(response.text).not.toContain("Owner Label");
      expect(validatePrintTokenMock).not.toHaveBeenCalled();
    });

    it("still accepts the owner's session token in the query", async () => {
      validateSessionMock.mockResolvedValue({
        id: "session-id",
        userId: "owner-id",
      });

      const app = await buildApp();
      const response = await request(app)
        .get("/print/recipe/recipe-id")
        .query({ version: "1", token: "session-token" });

      expect(response.status).toBe(200);
      expect(response.text).toContain("Owner Label");
      expect(validateSessionMock).toHaveBeenCalledWith("session-token");
    });
  });
});
