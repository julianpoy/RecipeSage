import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import { z, ZodError } from "zod";

const { captureExceptionMock, validateSessionMock, validatePrintTokenMock } =
  vi.hoisted(() => ({
    captureExceptionMock: vi.fn(),
    validateSessionMock: vi.fn(),
    validatePrintTokenMock: vi.fn(),
  }));

vi.mock("@recipesage/util/server/general", () => ({
  validateSession: validateSessionMock,
  extendSession: vi.fn(),
  validatePrintToken: validatePrintTokenMock,
}));

vi.mock("@sentry/node", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@sentry/node")>();
  return {
    ...actual,
    captureException: captureExceptionMock,
  };
});

import { AuthenticationEnforcement } from "./authenticationEnforcement";
import { defineHandler } from "./defineHandler";

const buildApp = (
  handler: ReturnType<typeof defineHandler>,
): express.Express => {
  const app = express();
  app.post("/thing", ...handler);
  return app;
};

describe("defineHandler response validation", () => {
  beforeEach(() => {
    captureExceptionMock.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("reports an informative error to Sentry when the response fails validation", async () => {
    const handler = defineHandler(
      {
        schema: {
          response: z.object({
            jobId: z.string(),
          }),
        },
        authentication: AuthenticationEnforcement.None,
        openapi: {
          operationId: "import-importPaprika",
          method: "post",
          path: "/import/job/paprika",
          tags: ["import"],
          summary: "Import recipes from a Paprika export",
        },
      },
      async () => ({
        statusCode: 200,
        data: { jobId: 123 },
      }),
    );

    const response = await request(buildApp(handler)).post("/thing");

    expect(response.status).toBe(500);
    expect(captureExceptionMock).toHaveBeenCalledOnce();

    const captured = captureExceptionMock.mock.calls[0][0];
    if (!(captured instanceof Error)) {
      throw new Error("expected an Error to be captured");
    }
    expect(captured.message).toContain("POST /import/job/paprika");
    expect(captured.cause).toBeInstanceOf(ZodError);
  });

  it("sends the validated response and does not report to Sentry on success", async () => {
    const handler = defineHandler(
      {
        schema: {
          response: z.object({
            jobId: z.string(),
          }),
        },
        authentication: AuthenticationEnforcement.None,
      },
      async () => ({
        statusCode: 201,
        data: { jobId: "abc", extra: "stripped" },
      }),
    );

    const response = await request(buildApp(handler)).post("/thing");

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ jobId: "abc" });
    expect(captureExceptionMock).not.toHaveBeenCalled();
  });
});

describe("defineHandler authentication", () => {
  const RECIPE_ID = "b0a4c6d2-9d9e-4a2f-8b6a-2f1f4b3c9d10";

  beforeEach(() => {
    validateSessionMock.mockReset();
    validatePrintTokenMock.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  const buildAuthApp = (options: { acceptPrintToken: boolean }) => {
    const handler = defineHandler(
      {
        schema: {
          params: z.object({
            recipeId: z.string(),
          }),
        },
        authentication: AuthenticationEnforcement.Required,
        printableResource: options.acceptPrintToken
          ? (params) => ({
              resourceType: "RECIPE",
              resourceId: params.recipeId,
            })
          : undefined,
      },
      async (_req, res) => ({
        statusCode: 200,
        data: { userId: res.locals.session.userId },
      }),
    );
    const app = express();
    app.get("/recipes/:recipeId", ...handler);
    return app;
  };

  const buildOptionalAuthApp = () => {
    const handler = defineHandler(
      {
        schema: {
          params: z.object({
            recipeId: z.string(),
          }),
        },
        authentication: AuthenticationEnforcement.Optional,
        printableResource: (params) => ({
          resourceType: "RECIPE",
          resourceId: params.recipeId,
        }),
      },
      async (_req, res) => ({
        statusCode: 200,
        data: { userId: res.locals.session?.userId ?? null },
      }),
    );
    const app = express();
    app.get("/recipes/:recipeId", ...handler);
    return app;
  };

  it("rejects a request with no token", async () => {
    const response = await request(
      buildAuthApp({ acceptPrintToken: true }),
    ).get(`/recipes/${RECIPE_ID}`);

    expect(response.status).toBe(401);
    expect(validateSessionMock).not.toHaveBeenCalled();
    expect(validatePrintTokenMock).not.toHaveBeenCalled();
  });

  it("ignores a print token that is passed more than once", async () => {
    const response = await request(
      buildAuthApp({ acceptPrintToken: true }),
    ).get(`/recipes/${RECIPE_ID}?printToken=abc&printToken=def`);

    expect(response.status).toBe(401);
    expect(validatePrintTokenMock).not.toHaveBeenCalled();
  });

  it("uses a session token in the query before a print token", async () => {
    validateSessionMock.mockResolvedValue({ userId: "session-user" });

    const response = await request(
      buildAuthApp({ acceptPrintToken: true }),
    ).get(`/recipes/${RECIPE_ID}?token=session-token&printToken=abc`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ userId: "session-user" });
    expect(validatePrintTokenMock).not.toHaveBeenCalled();
  });

  it("accepts a print token on an optional route", async () => {
    validatePrintTokenMock.mockResolvedValue({ userId: "print-user" });

    const response = await request(buildOptionalAuthApp()).get(
      `/recipes/${RECIPE_ID}?printToken=abc`,
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ userId: "print-user" });
  });

  it("continues with no user on an optional route when the print token does not validate", async () => {
    validatePrintTokenMock.mockResolvedValue(undefined);

    const response = await request(buildOptionalAuthApp()).get(
      `/recipes/${RECIPE_ID}?printToken=abc`,
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ userId: null });
  });

  it("accepts a print token on a route that allows it, for that route's resource", async () => {
    validatePrintTokenMock.mockResolvedValue({ userId: "print-user" });

    const response = await request(
      buildAuthApp({ acceptPrintToken: true }),
    ).get(`/recipes/${RECIPE_ID}?printToken=abc`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ userId: "print-user" });
    expect(validatePrintTokenMock).toHaveBeenCalledWith("abc", {
      resourceType: "RECIPE",
      resourceId: RECIPE_ID,
    });
  });

  it("ignores a print token on a route that does not allow it", async () => {
    const response = await request(
      buildAuthApp({ acceptPrintToken: false }),
    ).get(`/recipes/${RECIPE_ID}?printToken=abc`);

    expect(response.status).toBe(401);
    expect(validatePrintTokenMock).not.toHaveBeenCalled();
  });

  it("rejects a print token that does not validate", async () => {
    validatePrintTokenMock.mockResolvedValue(undefined);

    const response = await request(
      buildAuthApp({ acceptPrintToken: true }),
    ).get(`/recipes/${RECIPE_ID}?printToken=abc`);

    expect(response.status).toBe(401);
  });

  it("still accepts a user session token in the query", async () => {
    validateSessionMock.mockResolvedValue({ userId: "session-user" });

    const response = await request(
      buildAuthApp({ acceptPrintToken: false }),
    ).get(`/recipes/${RECIPE_ID}?token=session-token`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ userId: "session-user" });
    expect(validateSessionMock).toHaveBeenCalledWith("session-token");
  });

  it("uses the authorization header before a print token", async () => {
    validateSessionMock.mockResolvedValue({ userId: "header-user" });

    const response = await request(buildAuthApp({ acceptPrintToken: true }))
      .get(`/recipes/${RECIPE_ID}?printToken=abc`)
      .set("Authorization", "Bearer header-token");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ userId: "header-user" });
    expect(validatePrintTokenMock).not.toHaveBeenCalled();
  });
});
