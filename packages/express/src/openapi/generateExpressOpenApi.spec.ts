import { describe, it, expect } from "vitest";
import { z } from "zod";
import { oas32 } from "zod-openapi";
import "../routes";
import { generateExpressOpenApiParts } from "./generateExpressOpenApi";
import { registerOpenApiRoute } from "./registry";
import { AuthenticationEnforcement } from "../authenticationEnforcement";

registerOpenApiRoute({
  openapi: {
    operationId: "test-optionalNoInput",
    method: "get",
    path: "/__test/optional",
    tags: ["test"],
    summary: "Optional auth, no input",
  },
  authentication: AuthenticationEnforcement.Optional,
  schema: {},
});

registerOpenApiRoute({
  openapi: {
    operationId: "test-noneWithInput",
    method: "get",
    path: "/__test/none",
    tags: ["test"],
    summary: "No auth, with input",
  },
  authentication: AuthenticationEnforcement.None,
  schema: { query: z.object({ q: z.string() }) },
});

const parts = generateExpressOpenApiParts();

const requestSchema = (
  operation: oas32.OperationObject | undefined,
  mediaType: string,
) => {
  const requestBody = operation?.requestBody;
  if (!requestBody || !("content" in requestBody)) {
    return undefined;
  }
  const content = requestBody.content[mediaType];
  if (!content || !("schema" in content)) {
    return undefined;
  }
  return content.schema;
};

describe("generateExpressOpenApiParts", () => {
  it("documents the clip endpoints with bearer security", () => {
    const get = parts.paths["/clip"]?.get;
    const post = parts.paths["/clip"]?.post;

    expect(get?.security).toEqual([{ Authorization: [] }]);
    expect(post?.security).toEqual([{ Authorization: [] }]);
    expect(get?.parameters).toBeDefined();
    expect(get?.responses?.["200"]).toBeDefined();
  });

  it("documents the standard error responses for a required, input-taking route", () => {
    const get = parts.paths["/clip"]?.get;

    expect(get?.operationId).toBe("clip-clipFromUrl");
    expect(Object.keys(get?.responses ?? {}).sort()).toEqual([
      "200",
      "400",
      "401",
      "403",
      "500",
    ]);
  });

  it("marks optional-auth routes as anonymous-or-bearer and omits auth error responses", () => {
    const get = parts.paths["/__test/optional"]?.get;

    expect(get?.security).toEqual([{}, { Authorization: [] }]);
    expect(Object.keys(get?.responses ?? {}).sort()).toEqual(["200", "500"]);
  });

  it("omits security and auth error responses for unauthenticated routes but keeps 400 when input is taken", () => {
    const get = parts.paths["/__test/none"]?.get;

    expect(get?.security).toEqual([]);
    expect(Object.keys(get?.responses ?? {}).sort()).toEqual([
      "200",
      "400",
      "500",
    ]);
  });

  it("documents a file-upload import as multipart with a binary file", () => {
    const post = parts.paths["/import/job/paprika"]?.post;

    expect(requestSchema(post, "multipart/form-data")).toEqual({
      type: "object",
      properties: {
        file: { type: "string", format: "binary" },
      },
      required: ["file"],
    });
    expect(post?.responses?.["201"]).toBeDefined();
  });

  it("documents a JSON-body import as application/json", () => {
    const post = parts.paths["/import/job/urls"]?.post;

    expect(requestSchema(post, "application/json")).toBeDefined();
    expect(requestSchema(post, "multipart/form-data")).toBeUndefined();
  });

  it("documents a multi-file OCR upload as an array of binaries", () => {
    const post = parts.paths["/ml/getRecipeFromOCR"]?.post;

    expect(requestSchema(post, "multipart/form-data")).toEqual({
      type: "object",
      properties: {
        file: {
          type: "array",
          items: { type: "string", format: "binary" },
        },
      },
      required: ["file"],
    });
  });

  it("declares the bearer security scheme", () => {
    expect(parts.securitySchemes.Authorization).toEqual({
      type: "http",
      scheme: "bearer",
    });
  });

  it("does not document excluded routes", () => {
    const paths = Object.keys(parts.paths);
    expect(paths).not.toContain("/print/recipe/{recipeId}");
    expect(paths).not.toContain("/mealplans/{mealPlanId}/ical");
    expect(paths.some((path) => path.startsWith("/payments"))).toBe(false);
  });
});
