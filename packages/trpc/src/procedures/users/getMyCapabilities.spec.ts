import { test, anonymousTrpc, createActiveSubscription } from "../../testutils";

describe("getMyCapabilities", () => {
  describe("success", () => {
    test("returns all capabilities disabled for a user with no subscription", async ({
      trpc,
    }) => {
      const response = await trpc.users.getMyCapabilities();

      expect(response).toEqual({
        highResImages: false,
        multipleImages: false,
        expandablePreviews: false,
        assistantMoreMessages: false,
        moreUsageCredits: false,
        recipeVersionHistory: false,
      });
    });

    test("enables capabilities for a contributor", async ({ trpc, user }) => {
      await createActiveSubscription(user.id);

      const response = await trpc.users.getMyCapabilities();

      expect(response.multipleImages).toEqual(true);
      expect(response.recipeVersionHistory).toEqual(true);
    });

    test("returns all capabilities disabled when not logged in", async () => {
      const response = await anonymousTrpc.users.getMyCapabilities();

      expect(response).toEqual({
        highResImages: false,
        multipleImages: false,
        expandablePreviews: false,
        assistantMoreMessages: false,
        moreUsageCredits: false,
        recipeVersionHistory: false,
      });
    });
  });
});
