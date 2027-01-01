import { TRPCError } from "@trpc/server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { UserAlertError } from "@recipesage/util/server/trpc";

import { publicProcedure, router } from "./trpc";

describe("errors", () => {
  const getErrorData = async (cause?: Error) => {
    const response = await fetchRequestHandler({
      endpoint: "/trpc",
      req: new Request("http://localhost/trpc/fail"),
      router: router({
        fail: publicProcedure.query(() => {
          throw new TRPCError({ code: "FORBIDDEN", message: "Failed", cause });
        }),
      }),
      createContext: () => ({
        session: null,
        language: "",
        ip: null,
        appVersion: undefined,
      }),
    });
    const { error } = await response.json();
    return error.data;
  };

  test("contain the alert that the app shows to the user", async () => {
    const data = await getErrorData(
      new UserAlertError("Please update the app", "This needs a newer version"),
    );

    expect(data.httpStatus).toEqual(403);
    expect(data.alert).toEqual({
      header: "Please update the app",
      message: "This needs a newer version",
    });
  });

  test("contain no alert for other causes", async () => {
    const data = await getErrorData(new Error("Internal detail"));

    expect(data.httpStatus).toEqual(403);
    expect(data.alert).toBeUndefined();
  });
});
