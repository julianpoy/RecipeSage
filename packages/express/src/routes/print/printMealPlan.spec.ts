import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import path from "path";
import request from "supertest";

const mealPlanFindUniqueMock = vi.fn();
const mealPlanItemFindManyMock = vi.fn();
const getAccessToMealPlanMock = vi.fn();
const validateSessionMock = vi.fn();
const validatePrintTokenMock = vi.fn();

vi.mock("@recipesage/prisma", () => ({
  prisma: {
    mealPlan: {
      findUnique: (...args: unknown[]) => mealPlanFindUniqueMock(...args),
    },
    mealPlanItem: {
      findMany: (...args: unknown[]) => mealPlanItemFindManyMock(...args),
    },
  },
  PrintTokenResourceType: {
    RECIPE: "RECIPE",
    MEAL_PLAN: "MEAL_PLAN",
    SHOPPING_LIST: "SHOPPING_LIST",
  },
}));

vi.mock("@recipesage/util/server/db", () => ({
  getAccessToMealPlan: (...args: unknown[]) => getAccessToMealPlanMock(...args),
  MealPlanAccessLevel: {
    None: "none",
    Owner: "owner",
    Collaborator: "collaborator",
  },
}));

vi.mock("@recipesage/util/server/general", () => ({
  validateSession: (...args: unknown[]) => validateSessionMock(...args),
  extendSession: vi.fn(),
  validatePrintToken: (...args: unknown[]) => validatePrintTokenMock(...args),
  RateLimitTier: {},
  getRequestLanguage: () => "en-us",
  formatDateUTC: (date: Date) => date.toISOString().slice(0, 10),
  formatDateUTCLocalized: (dateStr: string) => dateStr,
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

const printQuery = {
  version: "1",
  viewType: "list",
  today: "2026-12-01",
};

describe("GET /print/mealPlan/:mealPlanId", () => {
  beforeEach(() => {
    mealPlanFindUniqueMock.mockReset();
    mealPlanFindUniqueMock.mockResolvedValue({
      id: "meal-plan-id",
      title: "Weekly Plan",
      customMealOptions: null,
    });
    mealPlanItemFindManyMock.mockReset();
    mealPlanItemFindManyMock.mockResolvedValue([
      {
        id: "item-id",
        title: "Pancakes",
        notes: "",
        scheduledDate: new Date("2026-12-02T00:00:00.000Z"),
        meal: "breakfast",
        recipeId: null,
        recipe: null,
      },
    ]);
    getAccessToMealPlanMock.mockReset();
    getAccessToMealPlanMock.mockResolvedValue({ level: "owner" });
    validateSessionMock.mockReset();
    validateSessionMock.mockResolvedValue(undefined);
    validatePrintTokenMock.mockReset();
    validatePrintTokenMock.mockResolvedValue(undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("prints for the user of a valid print token for this meal plan", async () => {
    validatePrintTokenMock.mockResolvedValue({ userId: "print-user-id" });

    const app = await buildApp();
    const response = await request(app)
      .get("/print/mealPlan/meal-plan-id")
      .query({ ...printQuery, printToken: "print-token" });

    expect(response.status).toBe(200);
    expect(response.text).toContain("Pancakes");
    expect(validatePrintTokenMock).toHaveBeenCalledWith("print-token", {
      resourceType: "MEAL_PLAN",
      resourceId: "meal-plan-id",
    });
    expect(getAccessToMealPlanMock).toHaveBeenCalledWith(
      "print-user-id",
      "meal-plan-id",
    );
  });

  it("returns unauthorized when the print token is not valid", async () => {
    const app = await buildApp();
    const response = await request(app)
      .get("/print/mealPlan/meal-plan-id")
      .query({ ...printQuery, printToken: "print-token" });

    expect(response.status).toBe(401);
    expect(response.text).not.toContain("Pancakes");
  });

  it("returns unauthorized when no token is passed", async () => {
    const app = await buildApp();
    const response = await request(app)
      .get("/print/mealPlan/meal-plan-id")
      .query(printQuery);

    expect(response.status).toBe(401);
    expect(response.text).not.toContain("Pancakes");
    expect(validatePrintTokenMock).not.toHaveBeenCalled();
  });

  it("returns not found when the user of the print token no longer has access", async () => {
    validatePrintTokenMock.mockResolvedValue({ userId: "print-user-id" });
    getAccessToMealPlanMock.mockResolvedValue({ level: "none" });

    const app = await buildApp();
    const response = await request(app)
      .get("/print/mealPlan/meal-plan-id")
      .query({ ...printQuery, printToken: "print-token" });

    expect(response.status).toBe(404);
    expect(response.text).not.toContain("Pancakes");
  });

  it("still accepts a session token in the query", async () => {
    validateSessionMock.mockResolvedValue({
      id: "session-id",
      userId: "session-user-id",
    });

    const app = await buildApp();
    const response = await request(app)
      .get("/print/mealPlan/meal-plan-id")
      .query({ ...printQuery, token: "session-token" });

    expect(response.status).toBe(200);
    expect(response.text).toContain("Pancakes");
    expect(validateSessionMock).toHaveBeenCalledWith("session-token");
    expect(getAccessToMealPlanMock).toHaveBeenCalledWith(
      "session-user-id",
      "meal-plan-id",
    );
    expect(validatePrintTokenMock).not.toHaveBeenCalled();
  });
});
