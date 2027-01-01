import { describe, it, expect, beforeEach, vi } from "vitest";
import { broadcastRecipeSharesUpdated } from "./broadcastRecipeSharesUpdated";

const { broadcastMock } = vi.hoisted(() => ({
  broadcastMock: vi.fn(),
}));

vi.mock("../grip", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  broadcastWSEventIgnoringErrors: broadcastMock,
}));

describe("broadcastRecipeSharesUpdated", () => {
  beforeEach(() => {
    broadcastMock.mockReset();
  });

  it("notifies each owner and recipient once", () => {
    broadcastRecipeSharesUpdated([
      { ownerUserId: "maria", recipientUserId: "jonas" },
      { ownerUserId: "maria", recipientUserId: "lena" },
      { ownerUserId: "jonas", recipientUserId: "maria" },
    ]);

    expect(broadcastMock.mock.calls.map(([userId]) => userId).sort()).toEqual([
      "jonas",
      "lena",
      "maria",
    ]);
  });

  it("notifies nobody when there are no shares", () => {
    broadcastRecipeSharesUpdated([]);

    expect(broadcastMock).not.toHaveBeenCalled();
  });
});
