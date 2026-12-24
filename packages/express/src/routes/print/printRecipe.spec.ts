import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import path from "path";
import request from "supertest";
import { prisma, type Recipe, type User } from "@recipesage/prisma";
import {
  friendshipFactory,
  labelFactory,
  recipeFactory,
  recipeShareFactory,
  userFactory,
} from "@recipesage/util/server/general";

const validateSessionMock = vi.fn();
const validatePrintTokenMock = vi.fn();

vi.mock("@recipesage/util/server/general", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  validateSession: (...args: unknown[]) => validateSessionMock(...args),
  extendSession: vi.fn(),
  validatePrintToken: (...args: unknown[]) => validatePrintTokenMock(...args),
  getAppUrl: (path: string) => `https://recipesage.example/app${path}`,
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

describe("GET /print/recipe/:recipeId", () => {
  let owner: User;
  let otherUser: User;
  let recipe: Recipe;
  let linkedRecipe: Recipe;

  beforeEach(async () => {
    validateSessionMock.mockReset();
    validateSessionMock.mockResolvedValue(undefined);
    validatePrintTokenMock.mockReset();
    validatePrintTokenMock.mockResolvedValue(undefined);

    owner = await prisma.user.create({ data: userFactory() });
    otherUser = await prisma.user.create({ data: userFactory() });
    linkedRecipe = await prisma.recipe.create({
      data: { ...recipeFactory(owner.id), title: "Linked Recipe" },
    });
    const label = await prisma.label.create({
      data: { ...labelFactory(owner.id), title: "Owner Label" },
    });
    recipe = await prisma.recipe.create({
      data: {
        ...recipeFactory(owner.id),
        title: "Test Recipe",
        recipePersonalDetails: {
          create: {
            userId: owner.id,
            rating: 5,
            lastMadeAt: new Date("2026-09-10"),
          },
        },
        recipeLabels: { create: { labelId: label.id } },
        recipeLinks: { create: { linkedRecipeId: linkedRecipe.id } },
      },
    });
  });

  afterEach(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [owner.id, otherUser.id] } },
    });
  });

  it("does not show the last made date unless it is enabled", async () => {
    const app = await buildApp();
    const response = await request(app)
      .get(`/print/recipe/${recipe.id}`)
      .query({ version: "1", today: "2026-09-18" });

    expect(response.status).toBe(200);
    expect(response.text).not.toContain("2026-09-10");
  });

  it("shows the last made date when it is enabled", async () => {
    const app = await buildApp();
    const response = await request(app)
      .get(`/print/recipe/${recipe.id}`)
      .query({ version: "1", today: "2026-09-18", showLastMade: "true" });

    expect(response.status).toBe(200);
    expect(response.text).toContain("2026-09-10");
  });

  it("shows linked recipes by default", async () => {
    const app = await buildApp();
    const response = await request(app)
      .get(`/print/recipe/${recipe.id}`)
      .query({ version: "1" });

    expect(response.status).toBe(200);
    expect(response.text).toContain("Linked Recipe");
    expect(response.text).toContain(
      `https://recipesage.example/app/recipe/${linkedRecipe.id}`,
    );
  });

  it("does not show linked recipes when they are hidden", async () => {
    const app = await buildApp();
    const response = await request(app)
      .get(`/print/recipe/${recipe.id}`)
      .query({ version: "1", hideLinkedRecipes: "true" });

    expect(response.status).toBe(200);
    expect(response.text).not.toContain("Linked Recipe");
  });

  describe("personal data", () => {
    const printFor = async (userId?: string) => {
      validatePrintTokenMock.mockResolvedValue(userId ? { userId } : undefined);
      const app = await buildApp();
      const { text } = await request(app)
        .get(`/print/recipe/${recipe.id}`)
        .query({
          version: "1",
          today: "2026-09-18",
          showLastMade: "true",
          printToken: userId ? "print-token" : undefined,
        });
      return {
        stars: text.split('class="star-filled"').length - 1,
        lastMadeAt: text.match(/2026-(?!09-18)\d{2}-\d{2}/)?.[0],
        hasOwnerLabel: text.includes("Owner Label"),
      };
    };

    const shareRecipe = async () => {
      await prisma.friendship.createMany({
        data: friendshipFactory(owner.id, otherUser.id),
      });
      await prisma.recipeShare.create({
        data: recipeShareFactory({
          ownerUserId: owner.id,
          recipientUserId: otherUser.id,
          recipeId: recipe.id,
        }),
      });
    };

    it("shows a friend their own rating and last made date on a shared recipe", async () => {
      await shareRecipe();
      await prisma.recipePersonalDetails.create({
        data: {
          userId: otherUser.id,
          recipeId: recipe.id,
          rating: 2,
          lastMadeAt: new Date("2026-05-05"),
        },
      });

      expect(await printFor(otherUser.id)).toEqual({
        stars: 2,
        lastMadeAt: "2026-05-05",
        hasOwnerLabel: false,
      });
    });

    it("does not show other users the owner's rating and last made date", async () => {
      const nothing = { stars: 0, lastMadeAt: undefined, hasOwnerLabel: false };

      expect(await printFor(otherUser.id)).toEqual(nothing);
      await shareRecipe();
      expect(await printFor(otherUser.id)).toEqual(nothing);
    });

    it("shows the owner their own rating, last made date and labels", async () => {
      expect(await printFor(owner.id)).toEqual({
        stars: 5,
        lastMadeAt: "2026-09-10",
        hasOwnerLabel: true,
      });
    });

    it("keeps the owner's rating and last made date on websites that embed the recipe", async () => {
      expect(await printFor()).toEqual({
        stars: 5,
        lastMadeAt: "2026-09-10",
        hasOwnerLabel: false,
      });
    });
  });

  describe("authentication", () => {
    it("checks the print token against this recipe", async () => {
      validatePrintTokenMock.mockResolvedValue({ userId: owner.id });

      const app = await buildApp();
      await request(app)
        .get(`/print/recipe/${recipe.id}`)
        .query({ version: "1", printToken: "print-token" });

      expect(validatePrintTokenMock).toHaveBeenCalledWith("print-token", {
        resourceType: "RECIPE",
        resourceId: recipe.id,
      });
    });

    it("shows the labels to the owner when opened with the owner's print token", async () => {
      validatePrintTokenMock.mockResolvedValue({ userId: owner.id });

      const app = await buildApp();
      const response = await request(app)
        .get(`/print/recipe/${recipe.id}`)
        .query({ version: "1", printToken: "print-token" });

      expect(response.status).toBe(200);
      expect(response.text).toContain("Owner Label");
    });

    it("does not show the labels when opened with the print token of another user", async () => {
      validatePrintTokenMock.mockResolvedValue({ userId: otherUser.id });

      const app = await buildApp();
      const response = await request(app)
        .get(`/print/recipe/${recipe.id}`)
        .query({ version: "1", printToken: "print-token" });

      expect(response.status).toBe(200);
      expect(response.text).not.toContain("Owner Label");
    });

    it("prints without the labels when the print token is not valid", async () => {
      const app = await buildApp();
      const response = await request(app)
        .get(`/print/recipe/${recipe.id}`)
        .query({ version: "1", printToken: "print-token" });

      expect(response.status).toBe(200);
      expect(response.text).toContain("Test Recipe");
      expect(response.text).not.toContain("Owner Label");
    });

    it("prints without the labels when no token is passed", async () => {
      const app = await buildApp();
      const response = await request(app)
        .get(`/print/recipe/${recipe.id}`)
        .query({ version: "1" });

      expect(response.status).toBe(200);
      expect(response.text).toContain("Test Recipe");
      expect(response.text).not.toContain("Owner Label");
      expect(validatePrintTokenMock).not.toHaveBeenCalled();
    });

    it("still accepts the owner's session token in the query", async () => {
      validateSessionMock.mockResolvedValue({
        id: "session-id",
        userId: owner.id,
      });

      const app = await buildApp();
      const response = await request(app)
        .get(`/print/recipe/${recipe.id}`)
        .query({ version: "1", token: "session-token" });

      expect(response.status).toBe(200);
      expect(response.text).toContain("Owner Label");
      expect(validateSessionMock).toHaveBeenCalledWith("session-token");
    });
  });
});
