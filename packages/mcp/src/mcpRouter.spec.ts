import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterAll,
  afterEach,
  vi,
} from "vitest";
import express from "express";
import request from "supertest";
import { faker } from "@faker-js/faker";
import { prisma, User } from "@recipesage/prisma";
import {
  config,
  friendshipFactory,
  generatePersonalAccessToken,
  generateSession,
  getOAuthProvider,
  labelFactory,
  OAUTH_IDLE_CONNECTION_LIFETIME_SECONDS,
  recipeFactory,
  recipeShareFactory,
  SessionType,
  userFactory,
} from "@recipesage/util/server/general";
import type { OAuthScope } from "@recipesage/util/shared";

config.api.publicUrl = "http://mcp.test/api";

const MCP_RESOURCE = "http://mcp.test/api/mcp";

const buildApp = async () => {
  const { mcpRouter } = await import("./mcpRouter");
  const app = express();
  app.use(mcpRouter);
  return app;
};

const parseJsonRpcResponse = (response: request.Response) => {
  const contentType = response.headers["content-type"] || "";
  if (contentType.startsWith("text/event-stream")) {
    const dataLine = response.text
      .split("\n")
      .find((line) => line.startsWith("data:"));
    return JSON.parse(dataLine?.slice("data:".length) || "{}");
  }
  return response.body;
};

describe("mcpRouter", () => {
  let app: express.Express;
  let user: User;

  const createToken = async (scopes: OAuthScope[], expiresAt?: Date) => {
    const { token, tokenHash } = generatePersonalAccessToken();
    await prisma.personalAccessToken.create({
      data: {
        userId: user.id,
        name: "test",
        tokenHash,
        scopes,
        expiresAt: expiresAt || new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    return token;
  };

  const callMcp = (
    token: string | undefined,
    method: string,
    params: Record<string, unknown> = {},
  ) => {
    const pending = request(app)
      .post("/mcp")
      .set("content-type", "application/json")
      .set("accept", "application/json, text/event-stream")
      .set("mcp-protocol-version", "2025-11-25");
    if (token) pending.set("authorization", `Bearer ${token}`);
    return pending.send({ jsonrpc: "2.0", id: 1, method, params });
  };

  beforeAll(async () => {
    app = await buildApp();
    user = await prisma.user.create({ data: userFactory() });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: user.id } });
  });

  it("serves protected resource metadata", async () => {
    const response = await request(app).get(
      "/.well-known/oauth-protected-resource/mcp",
    );

    expect(response.status).toEqual(200);
    expect(response.body.resource).toEqual("http://mcp.test/api/mcp");
    expect(response.body.authorization_servers).toEqual([
      "http://mcp.test/api/oauth",
    ]);
  });

  it("challenges requests without a token", async () => {
    const response = await callMcp(undefined, "tools/list");

    expect(response.status).toEqual(401);
    expect(response.headers["www-authenticate"]).toContain(
      'resource_metadata="http://mcp.test/api/.well-known/oauth-protected-resource/mcp"',
    );
  });

  it("rejects RecipeSage session tokens", async () => {
    const session = await generateSession(user.id, SessionType.User);

    const response = await callMcp(session.token, "tools/list");

    expect(response.status).toEqual(401);
  });

  it("rejects expired personal access tokens", async () => {
    const token = await createToken(
      ["recipes:read"],
      new Date(Date.now() - 1000),
    );

    const response = await callMcp(token, "tools/list");

    expect(response.status).toEqual(401);
  });

  it("only lists tools allowed by the token's scopes", async () => {
    const token = await createToken(["recipes:read", "shoppingLists:read"]);

    const response = await callMcp(token, "tools/list");

    expect(response.status).toEqual(200);
    const toolNames: string[] = parseJsonRpcResponse(response).result.tools.map(
      (tool: { name: string }) => tool.name,
    );
    expect(toolNames).toContain("search_recipes");
    expect(toolNames).toContain("list_shopping_lists");
    expect(toolNames).not.toContain("create_recipe");
    expect(toolNames).not.toContain("list_meal_plans");
  });

  it("creates and reads a recipe for the token's user", async () => {
    const token = await createToken(["recipes:read", "recipes:write"]);

    const createResponse = await callMcp(token, "tools/call", {
      name: "create_recipe",
      arguments: {
        title: "Tomato Soup",
        ingredients: "4 tomatoes\n1 onion",
        instructions: "Chop\nSimmer",
        labels: ["Soup"],
      },
    });
    const createResult = parseJsonRpcResponse(createResponse).result;
    expect(createResult.isError).toBeFalsy();
    const recipeId = createResult.structuredContent.recipe.id;

    const recipe = await prisma.recipe.findUniqueOrThrow({
      where: { id: recipeId },
      include: { recipeLabels: { include: { label: true } } },
    });
    expect(recipe.userId).toEqual(user.id);
    expect(
      recipe.recipeLabels.map((recipeLabel) => recipeLabel.label.title),
    ).toEqual(["soup"]);

    const getResponse = await callMcp(token, "tools/call", {
      name: "get_recipe",
      arguments: { id: recipeId },
    });
    const getResult = parseJsonRpcResponse(getResponse).result;
    expect(getResult.structuredContent.recipe.ingredients).toEqual(
      "4 tomatoes\n1 onion",
    );
  });

  const callTool = async (
    token: string,
    name: string,
    args: Record<string, unknown>,
  ) => {
    const response = await callMcp(token, "tools/call", {
      name,
      arguments: args,
    });
    const result = parseJsonRpcResponse(response).result;
    expect(result.isError).toBeFalsy();
    return result.structuredContent;
  };

  const callToolError = async (
    token: string,
    name: string,
    args: Record<string, unknown>,
  ): Promise<string> => {
    const response = await callMcp(token, "tools/call", {
      name,
      arguments: args,
    });
    const { error, result } = parseJsonRpcResponse(response);
    expect(error || result.isError).toBeTruthy();
    return error?.message ?? result.content[0].text;
  };

  it("manages labels and label groups", async () => {
    const token = await createToken(["recipes:read", "recipes:write"]);

    const { label } = await callTool(token, "create_label", {
      title: "Italian",
    });
    const { labelGroup } = await callTool(token, "create_label_group", {
      title: "Cuisine",
      labelIds: [label.id],
    });

    const { labelGroups } = await callTool(token, "list_label_groups", {});
    expect(labelGroups).toEqual([
      {
        id: labelGroup.id,
        title: "Cuisine",
        warnWhenNotPresent: false,
        labels: [{ id: label.id, title: "italian" }],
      },
    ]);

    await callTool(token, "update_label", {
      id: label.id,
      labelGroupId: null,
    });
    const { labels } = await callTool(token, "list_labels", {});
    expect(labels).toContainEqual({
      id: label.id,
      title: "italian",
      recipeCount: 0,
      labelGroup: null,
    });
  });

  it("merges labels", async () => {
    const token = await createToken(["recipes:read", "recipes:write"]);
    const { recipe } = await callTool(token, "create_recipe", {
      title: "Lasagna",
      labels: ["pasta"],
    });
    const { label: target } = await callTool(token, "create_label", {
      title: "noodles",
    });
    const { labels } = await callTool(token, "list_labels", {});
    const source = labels.find(
      (label: { title: string }) => label.title === "pasta",
    );

    await callTool(token, "merge_labels", {
      sourceLabelId: source.id,
      targetLabelId: target.id,
    });

    const { recipe: merged } = await callTool(token, "get_recipe", {
      id: recipe.id,
    });
    expect(merged.labels).toEqual(["noodles"]);
  });

  it("links recipes together", async () => {
    const token = await createToken(["recipes:read", "recipes:write"]);
    const { recipe: sauce } = await callTool(token, "create_recipe", {
      title: "Tomato Sauce",
    });
    const { recipe: pasta } = await callTool(token, "create_recipe", {
      title: "Pasta",
      linkedRecipeIds: [sauce.id],
    });

    expect(pasta.linkedRecipes).toEqual([
      { id: sauce.id, title: "Tomato Sauce" },
    ]);

    const { recipe: unlinked } = await callTool(token, "update_recipe", {
      id: pasta.id,
      linkedRecipeIds: [],
      expectedSyncUpdatedAt: pasta.syncUpdatedAt,
    });
    expect(unlinked.linkedRecipes).toEqual([]);
  });

  it("plans meals and changes them", async () => {
    const token = await createToken(["mealPlans:read", "mealPlans:write"]);

    const { mealPlanId } = await callTool(token, "create_meal_plan", {
      title: "Week",
    });
    await callTool(token, "update_meal_plan", {
      id: mealPlanId,
      meals: ["Breakfast", "Second breakfast", "Dinner"],
    });
    await callTool(token, "add_meal_plan_items", {
      mealPlanId,
      items: [
        {
          title: "Toast",
          scheduledDate: "2026-12-01",
          meal: "Second breakfast",
        },
      ],
    });

    const { items } = await callTool(token, "get_meal_plan_items", {
      mealPlanId,
      startDate: "2026-12-01",
      endDate: "2026-12-07",
    });
    expect(items).toHaveLength(1);

    await callTool(token, "update_meal_plan_items", {
      mealPlanId,
      items: [
        {
          id: items[0].id,
          title: "Toast",
          scheduledDate: "2026-12-02",
          meal: "Dinner",
          recipeId: null,
        },
      ],
    });

    const { items: movedItems } = await callTool(token, "get_meal_plan_items", {
      mealPlanId,
      startDate: "2026-12-01",
      endDate: "2026-12-07",
    });
    expect(movedItems[0]).toMatchObject({
      scheduledDate: "2026-12-02",
      meal: "Dinner",
    });

    const { mealPlans } = await callTool(token, "list_meal_plans", {});
    expect(mealPlans[0].meals.slice(0, 3)).toEqual([
      "breakfast",
      "Second breakfast",
      "dinner",
    ]);
  });

  it("does not let a user add meals to another user's meal plan", async () => {
    const otherUser = await prisma.user.create({ data: userFactory() });
    const otherMealPlan = await prisma.mealPlan.create({
      data: { userId: otherUser.id, title: "Private" },
    });
    const token = await createToken(["mealPlans:read", "mealPlans:write"]);

    const response = await callMcp(token, "tools/call", {
      name: "add_meal_plan_items",
      arguments: {
        mealPlanId: otherMealPlan.id,
        items: [
          { title: "Toast", scheduledDate: "2026-12-01", meal: "dinner" },
        ],
      },
    });

    expect(parseJsonRpcResponse(response).result.isError).toBe(true);
    expect(
      await prisma.mealPlanItem.count({
        where: { mealPlanId: otherMealPlan.id },
      }),
    ).toEqual(0);

    await prisma.user.delete({ where: { id: otherUser.id } });
  });

  it("manages shopping list items", async () => {
    const token = await createToken([
      "shoppingLists:read",
      "shoppingLists:write",
    ]);

    const { shoppingListId } = await callTool(token, "create_shopping_list", {
      title: "Groceries",
    });
    await callTool(token, "add_shopping_list_items", {
      shoppingListId,
      items: [
        { title: "milk", categoryTitle: "::dairy" },
        { title: "bread", categoryTitle: "Bakery aisle" },
      ],
    });

    const { items } = await callTool(token, "get_shopping_list_items", {
      shoppingListId,
    });
    const categoriesByTitle = Object.fromEntries(
      items.map(
        (item: {
          title: string;
          categoryTitle: string;
          categoryDisplayTitle: string;
        }) => [item.title, [item.categoryTitle, item.categoryDisplayTitle]],
      ),
    );
    expect(categoriesByTitle).toEqual({
      milk: ["::dairy", "Dairy"],
      bread: ["Bakery aisle", "Bakery aisle"],
    });

    const milk = items.find((item: { title: string }) => item.title === "milk");
    await callTool(token, "update_shopping_list_items", {
      shoppingListId,
      items: [{ id: milk.id, completed: true }],
    });
    await callTool(token, "delete_shopping_list_items", {
      shoppingListId,
      ids: [milk.id],
    });

    const { items: remaining } = await callTool(
      token,
      "get_shopping_list_items",
      { shoppingListId },
    );
    expect(remaining.map((item: { title: string }) => item.title)).toEqual([
      "bread",
    ]);
  });

  it("does not let a user change another user's recipe", async () => {
    const otherUser = await prisma.user.create({ data: userFactory() });
    const otherRecipe = await prisma.recipe.create({
      data: {
        ...recipeFactory(otherUser.id),
        title: "Not yours",
      },
    });
    const token = await createToken(["recipes:read", "recipes:write"]);

    const response = await callMcp(token, "tools/call", {
      name: "update_recipe",
      arguments: { id: otherRecipe.id, title: "Changed" },
    });

    const result = parseJsonRpcResponse(response).result;
    expect(result.isError).toBe(true);
    const unchanged = await prisma.recipe.findUniqueOrThrow({
      where: { id: otherRecipe.id },
    });
    expect(unchanged.title).toEqual("Not yours");

    await prisma.user.delete({ where: { id: otherUser.id } });
  });

  it("reads and deletes several recipes at once", async () => {
    const recipes = await Promise.all(
      ["First", "Second"].map((title) =>
        prisma.recipe.create({
          data: {
            ...recipeFactory(user.id),
            title,
          },
        }),
      ),
    );
    const recipeIds = recipes.map((recipe) => recipe.id);
    const missingId = faker.string.uuid();
    const token = await createToken(["recipes:read", "recipes:write"]);

    const fetched = await callTool(token, "get_recipes", {
      ids: [...recipeIds, missingId],
    });
    expect(
      fetched.recipes.map((recipe: { title: string }) => recipe.title).sort(),
    ).toEqual(["First", "Second"]);
    expect(fetched.notFoundIds).toEqual([missingId]);

    await callTool(token, "delete_recipes", { ids: recipeIds });

    expect(
      await prisma.recipe.count({ where: { id: { in: recipeIds } } }),
    ).toEqual(0);
  });

  it("shares with friends and lets a collaborator leave", async () => {
    const friendData = userFactory();
    const friend = await prisma.user.create({
      data: { ...friendData, email: friendData.email.toLowerCase() },
    });
    const ownRecipe = await prisma.recipe.create({
      data: {
        ...recipeFactory(user.id),
        title: "Shared soup",
      },
    });
    const token = await createToken([
      "recipes:read",
      "mealPlans:read",
      "mealPlans:write",
      "sharing",
    ]);

    const { person } = await callTool(token, "find_person", {
      email: friend.email,
    });
    expect(person.id).toEqual(friend.id);

    await callTool(token, "add_friend", { friendId: friend.id });
    const friends = await callTool(token, "list_friends", {});
    expect(
      friends.outgoingRequests.map((request: { id: string }) => request.id),
    ).toEqual([friend.id]);

    const { mealPlanId } = await callTool(token, "create_meal_plan", {
      title: "Family dinners",
    });
    const collaboratorArgs = {
      mealPlanId,
      collaboratorUserIds: [friend.id],
    };
    expect(
      await callToolError(
        token,
        "set_meal_plan_collaborators",
        collaboratorArgs,
      ),
    ).toContain("friends who accepted");

    await prisma.friendship.create({
      data: { userId: friend.id, friendId: user.id },
    });
    await callTool(token, "set_meal_plan_collaborators", collaboratorArgs);
    const { mealPlans } = await callTool(token, "list_meal_plans", {});
    expect(
      mealPlans.find((mealPlan: { id: string }) => mealPlan.id === mealPlanId)
        .collaborators,
    ).toEqual([{ id: friend.id, name: friend.name }]);

    await callTool(token, "send_recipe", {
      recipeId: ownRecipe.id,
      toUserId: friend.id,
    });
    expect(
      await prisma.recipe.count({
        where: { userId: friend.id, folder: "inbox", title: "Shared soup" },
      }),
    ).toEqual(1);

    const { token: friendToken, tokenHash: friendTokenHash } =
      generatePersonalAccessToken();
    await prisma.personalAccessToken.create({
      data: {
        userId: friend.id,
        name: "test",
        tokenHash: friendTokenHash,
        scopes: ["mealPlans:write", "sharing"],
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    await callTool(friendToken, "leave_meal_plan", { mealPlanId });
    expect(
      await prisma.mealPlanCollaborator.count({
        where: { mealPlanId, userId: friend.id },
      }),
    ).toEqual(0);

    await prisma.user.delete({ where: { id: friend.id } });
  });

  describe("sharing recipes with a friend", () => {
    const scopes: OAuthScope[] = ["recipes:read", "recipes:write", "sharing"];
    let friend: User;
    let friendToken: string;

    beforeEach(async () => {
      friend = await prisma.user.create({ data: userFactory() });
      await prisma.friendship.createMany({
        data: friendshipFactory(user.id, friend.id),
      });
      const { token, tokenHash } = generatePersonalAccessToken();
      await prisma.personalAccessToken.create({
        data: {
          userId: friend.id,
          name: "test",
          tokenHash,
          scopes,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      friendToken = token;
    });

    afterEach(async () => {
      await prisma.user.delete({ where: { id: friend.id } });
    });

    it("shares, reads and stops sharing", async () => {
      const token = await createToken(scopes);
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });
      const label = await prisma.label.create({ data: labelFactory(user.id) });
      const friendIds = [friend.id];

      await callTool(token, "share_recipes", {
        friendIds,
        recipeIds: [recipe.id],
        accessLevel: "VIEWER",
      });
      await callTool(token, "share_recipes", {
        friendIds,
        labelIds: [label.id],
        accessLevel: "EDITOR",
      });

      const { sharedByUser } = await callTool(token, "get_recipe_shares", {
        friendId: friend.id,
      });
      expect(sharedByUser).toMatchObject([
        {
          type: "LABEL",
          label: { id: label.id },
          accessLevel: "EDITOR",
          isFriendRequestAccepted: true,
        },
        { type: "RECIPE", recipe: { id: recipe.id }, accessLevel: "VIEWER" },
      ]);
      const { sharedByFriend } = await callTool(
        friendToken,
        "get_recipe_shares",
        { friendId: user.id },
      );
      expect(sharedByFriend).toEqual(sharedByUser);

      await callTool(token, "share_recipes", {
        friendIds,
        allRecipes: true,
        accessLevel: "EDITOR",
      });
      const { sharedByUser: allShares } = await callTool(
        token,
        "get_recipe_shares",
        { friendId: friend.id },
      );
      expect(allShares).toHaveLength(sharedByFriend.length + 1);
      expect(allShares[0]).toMatchObject({
        type: "ALL_RECIPES",
        accessLevel: "EDITOR",
      });

      await callTool(friendToken, "stop_sharing_recipes", {
        shareIds: allShares.map((share: { id: string }) => share.id),
      });
      expect(
        await prisma.recipeShare.count({ where: { ownerUserId: user.id } }),
      ).toEqual(0);
      expect(
        await callToolError(token, "share_recipes", {
          friendIds,
          accessLevel: "EDITOR",
        }),
      ).toContain("Pass allRecipes");
    });

    it("lets a friend with view access change only their own labels, rating and last made date", async () => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          recipePersonalDetails: { create: { userId: user.id, rating: 5 } },
        },
      });
      const recipeShare = await prisma.recipeShare.create({
        data: recipeShareFactory({
          ownerUserId: user.id,
          recipientUserId: friend.id,
          recipeId: recipe.id,
        }),
      });

      const { recipe: updated } = await callTool(friendToken, "update_recipe", {
        id: recipe.id,
        labels: ["weekend"],
        rating: 2,
        lastMadeAt: "2026-05-05",
      });
      expect(updated).toMatchObject({
        accessLevel: "VIEWER",
        labels: ["weekend"],
        rating: 2,
        lastMadeAt: "2026-05-05",
      });
      expect(
        await callToolError(friendToken, "update_recipe", {
          id: recipe.id,
          title: "No",
        }),
      ).toContain("You can only change your own labels");

      await prisma.recipeShare.update({
        where: { id: recipeShare.id },
        data: { accessLevel: "EDITOR" },
      });
      expect(
        await callToolError(friendToken, "update_recipe", {
          id: recipe.id,
          title: "Yes",
        }),
      ).toContain("pass its syncUpdatedAt as expectedSyncUpdatedAt");
      await callTool(friendToken, "update_recipe", {
        id: recipe.id,
        title: "Yes",
        expectedSyncUpdatedAt: updated.syncUpdatedAt,
      });

      expect(
        await prisma.recipe.findUniqueOrThrow({
          where: { id: recipe.id },
          include: {
            recipePersonalDetails: { where: { userId: user.id } },
          },
        }),
      ).toMatchObject({
        title: "Yes",
        recipePersonalDetails: [{ rating: 5 }],
        ingredients: recipe.ingredients,
      });
    });

    it("rejects an update when someone changed the recipe after it was read", async () => {
      const token = await createToken(scopes);
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });

      const { recipe: readRecipe } = await callTool(token, "get_recipe", {
        id: recipe.id,
      });
      await prisma.recipe.update({
        where: { id: recipe.id },
        data: { title: "First" },
      });

      expect(
        await callToolError(token, "update_recipe", {
          id: recipe.id,
          title: "Second",
          expectedSyncUpdatedAt: readRecipe.syncUpdatedAt,
        }),
      ).toContain("This recipe was changed since you loaded it");
    });

    it("does not publish a profile item that is not public", async () => {
      const token = await createToken(scopes);
      const update = (visibility?: string) => ({
        profileItems: [{ title: "Mine", type: "all-recipes", visibility }],
      });

      await callToolError(token, "update_my_profile", update("friends-only"));
      const where = { userId: user.id };
      expect(await prisma.profileItem.count({ where })).toEqual(0);

      await callTool(token, "update_my_profile", update("public"));
      expect(await prisma.profileItem.count({ where })).toEqual(1);
    });
  });

  it("records when an OAuth connection was last used", async () => {
    const provider = await getOAuthProvider();
    const clientId = faker.string.alphanumeric(32);
    await prisma.oAuthRecord.create({
      data: {
        model: "Client",
        id: clientId,
        payload: JSON.stringify({
          client_id: clientId,
          client_name: "Test Agent",
          redirect_uris: ["http://127.0.0.1:9999/callback"],
          token_endpoint_auth_method: "none",
          grant_types: ["authorization_code"],
          response_types: ["code"],
          application_type: "native",
        }),
      },
    });
    const client = await provider.Client.find(clientId);
    if (!client) throw new Error("Client was not stored");

    const grant = new provider.Grant({ accountId: user.id, clientId });
    grant.addResourceScope(MCP_RESOURCE, "recipes:read");
    const grantId = await grant.save();
    await prisma.oAuthRecord.update({
      where: { model_id: { model: "Grant", id: grantId } },
      data: { expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
    });

    const accessToken = await new provider.AccessToken({
      accountId: user.id,
      client,
      grantId,
      gty: "authorization_code",
      scope: "recipes:read",
      aud: MCP_RESOURCE,
    }).save();

    const response = await callMcp(accessToken, "tools/list");
    expect(response.status).toEqual(200);

    await vi.waitFor(async () => {
      const grantRecord = await prisma.oAuthRecord.findUniqueOrThrow({
        where: { model_id: { model: "Grant", id: grantId } },
      });
      expect(grantRecord.lastUsedAt).not.toBeNull();
      expect(grantRecord.expiresAt?.getTime()).toBeGreaterThan(
        Date.now() + (OAUTH_IDLE_CONNECTION_LIFETIME_SECONDS - 60) * 1000,
      );
      expect(grantRecord.expiresAt?.getTime()).toBeLessThanOrEqual(
        Date.now() + OAUTH_IDLE_CONNECTION_LIFETIME_SECONDS * 1000,
      );
    });

    await prisma.oAuthRecord.deleteMany({ where: { clientId } });
    await prisma.oAuthRecord.deleteMany({
      where: { model: "Client", id: clientId },
    });
  });
});
