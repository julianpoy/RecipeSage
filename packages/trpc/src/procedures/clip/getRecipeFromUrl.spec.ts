import {
  ClipFetchError,
  CreditLimitExceededError,
} from "@recipesage/util/server/general";
import { test } from "../../testutils";

const { clipUrlMock, assertCreditsAvailableMock, recordCreditsSpentMock } =
  vi.hoisted(() => ({
    clipUrlMock: vi.fn(),
    assertCreditsAvailableMock: vi.fn(),
    recordCreditsSpentMock: vi.fn(),
  }));

vi.mock("@recipesage/util/server/general", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@recipesage/util/server/general")>();
  return {
    ...actual,
    clipUrl: clipUrlMock,
    assertCreditsAvailable: assertCreditsAvailableMock,
    recordCreditsSpent: recordCreditsSpentMock,
  };
});

describe("getRecipeFromUrl", () => {
  beforeEach(() => {
    clipUrlMock.mockReset();
    assertCreditsAvailableMock.mockReset();
    recordCreditsSpentMock.mockReset();
  });

  describe("success", () => {
    test("returns the clipped recipe with only URL images", async ({
      trpc,
      user,
    }) => {
      clipUrlMock.mockResolvedValue({
        recipe: {
          title: "Soup",
          ingredients: "broth",
          instructions: "heat",
        },
        labels: [],
        images: ["https://example.com/soup.jpg", Buffer.from("image")],
      });

      const result = await trpc.clip.getRecipeFromUrl({
        url: " https://example.com/soup ",
      });

      expect(assertCreditsAvailableMock).toHaveBeenCalledWith(
        user.id,
        "clipUrl",
      );
      expect(clipUrlMock).toHaveBeenCalledWith("https://example.com/soup");
      expect(recordCreditsSpentMock).toHaveBeenCalledWith(user.id, "clipUrl");
      expect(result).toEqual({
        recipe: {
          title: "Soup",
          ingredients: "broth",
          instructions: "heat",
        },
        labels: [],
        images: ["https://example.com/soup.jpg"],
      });
    });

    test("does not spend credits when no recipe was found", async ({
      trpc,
    }) => {
      clipUrlMock.mockResolvedValue({
        recipe: {
          title: "Error",
        },
        labels: [],
        images: [],
      });

      await trpc.clip.getRecipeFromUrl({ url: "https://example.com/soup" });

      expect(recordCreditsSpentMock).not.toHaveBeenCalled();
    });
  });

  describe("error", () => {
    test("returns TOO_MANY_REQUESTS when the user has no credits left", async ({
      trpc,
    }) => {
      assertCreditsAvailableMock.mockRejectedValue(
        new CreditLimitExceededError(),
      );

      await expect(
        trpc.clip.getRecipeFromUrl({ url: "https://example.com/soup" }),
      ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
      expect(clipUrlMock).not.toHaveBeenCalled();
    });

    test("returns BAD_REQUEST when the site cannot be reached", async ({
      trpc,
    }) => {
      clipUrlMock.mockRejectedValue(new ClipFetchError());

      await expect(
        trpc.clip.getRecipeFromUrl({ url: "https://example.com/soup" }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });
  });
});
