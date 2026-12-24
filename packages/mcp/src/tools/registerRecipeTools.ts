import { z } from "zod";
import { isRecipeRecognitionSuccess } from "@recipesage/util/server/general";
import { MULTIPLE_IMAGES_UNLOCKED_LIMIT } from "@recipesage/util/server/capabilities";
import { SEARCH_TERM_LENGTH_LIMIT } from "@recipesage/util/shared";
import type { McpToolContext } from "../McpToolContext";
import { McpToolError } from "../McpToolError";
import { runMcpTool } from "../runMcpTool";
import { formatRecipe } from "./formatRecipe";
import { formatRecipeSummaryLite } from "./formatRecipeSummaryLite";
import { recipeNutritionSchema } from "./recipeNutritionSchema";
import { toRecipeNutritionFields } from "./toRecipeNutritionFields";
import { createRecipeImagesFromUrls } from "./createRecipeImagesFromUrls";
import { getOrCreateLabelIdsByTitle } from "./getOrCreateLabelIdsByTitle";

const MAX_LABELS_PER_RECIPE = 40;
const MAX_LINKED_RECIPES = 100;
const MAX_RECIPE_IDS = 100;
const RECIPE_TITLE_MAX_LENGTH = 254;

const includeFriendsSchema = z
  .boolean()
  .optional()
  .describe(
    "Also include recipes that friends share with the user, and recipes on friends' public profiles",
  );

const folderSchema = z
  .enum(["main", "inbox"])
  .describe(
    'The folder to use. "main" is the user\'s recipe collection. "inbox" holds recipes that other users have sent to this user.',
  );

const labelTitlesSchema = z
  .array(z.string().trim().min(1).max(100))
  .max(MAX_LABELS_PER_RECIPE)
  .describe(
    "Label titles. Labels that do not exist yet are created. Titles are stored in lowercase.",
  );

const imageUrlsSchema = z
  .array(z.url())
  .max(MULTIPLE_IMAGES_UNLOCKED_LIMIT)
  .describe(
    "Public image URLs to download and attach to the recipe. Users without the multiple images feature can have only one image per recipe, so extra images are skipped.",
  );

const linkedRecipeIdsSchema = z
  .array(z.uuid())
  .max(MAX_LINKED_RECIPES)
  .describe(
    "IDs of other recipes to link from this recipe, such as a sauce used in a main dish",
  );

const ingredientsDescription =
  "One ingredient per line. A line wrapped in square brackets, such as [For the sauce], is shown as a section header.";
const instructionsDescription =
  "One step per line. A line wrapped in square brackets, such as [Make the sauce], is shown as a section header.";

const recipeFieldsShape = {
  description: z.string().max(10000).optional(),
  yield: z
    .string()
    .max(254)
    .optional()
    .describe('How much the recipe makes, e.g. "4 servings"'),
  activeTime: z
    .string()
    .max(254)
    .optional()
    .describe('Hands-on time, e.g. "20 minutes"'),
  totalTime: z
    .string()
    .max(254)
    .optional()
    .describe('Total time including cooking and resting, e.g. "1 hour"'),
  source: z
    .string()
    .max(254)
    .optional()
    .describe("Where the recipe came from, e.g. a cookbook or website name"),
  url: z.string().max(2048).optional().describe("The original recipe URL"),
  notes: z.string().max(100000).optional(),
  ingredients: z
    .string()
    .max(100000)
    .optional()
    .describe(ingredientsDescription),
  instructions: z
    .string()
    .max(100000)
    .optional()
    .describe(instructionsDescription),
  rating: z
    .number()
    .int()
    .min(1)
    .max(5)
    .nullable()
    .optional()
    .describe("Star rating from 1 to 5, or null for no rating"),
  lastMadeAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .describe("The date the user last made this recipe, as YYYY-MM-DD"),
  linkedRecipeIds: linkedRecipeIdsSchema.optional(),
  nutrition: recipeNutritionSchema.optional(),
};

export const registerRecipeTools = (context: McpToolContext) => {
  const { server, trpc, userId, scopes } = context;

  if (scopes.includes("recipes:read")) {
    server.registerTool(
      "search_recipes",
      {
        title: "Search recipes",
        description:
          "Full-text search over the user's recipes by title, ingredients, instructions, notes and other fields. Returns recipe summaries without ingredients or instructions. Use get_recipe to read a full recipe.",
        inputSchema: z.object({
          includeFriends: includeFriendsSchema,
          query: z.string().trim().min(1).max(SEARCH_TERM_LENGTH_LIMIT),
          folder: folderSchema.optional(),
          labels: z
            .array(z.string())
            .optional()
            .describe(
              "Only include recipes that have one of the user's own labels with these titles",
            ),
        }),
        annotations: {
          readOnlyHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          const result = await trpc.recipes.searchRecipesV2({
            includeAllFriends: args.includeFriends,
            searchTerm: args.query,
            folder: args.folder ?? "main",
            labels: args.labels,
          });

          return {
            totalCount: result.totalCount,
            recipes: result.recipes.map((recipe) =>
              formatRecipeSummaryLite(recipe, userId),
            ),
          };
        }),
    );

    server.registerTool(
      "list_recipes",
      {
        title: "List recipes",
        description:
          "Lists the user's recipes page by page, with optional label and rating filters. Returns recipe summaries without ingredients or instructions. Use get_recipe to read a full recipe.",
        inputSchema: z.object({
          includeFriends: includeFriendsSchema,
          folder: folderSchema.optional(),
          labels: z
            .array(z.string())
            .optional()
            .describe(
              "Only include recipes that have one of the user's own labels with these titles",
            ),
          labelIntersection: z
            .boolean()
            .optional()
            .describe(
              "When true, recipes must have all of the given labels. When false or omitted, any one label is enough.",
            ),
          ratings: z
            .array(z.number().int().min(1).max(5))
            .optional()
            .describe("Only include recipes with one of these star ratings"),
          orderBy: z
            .enum(["title", "createdAt", "updatedAt", "lastMadeAt"])
            .optional(),
          orderDirection: z.enum(["asc", "desc"]).optional(),
          offset: z.number().int().min(0).optional(),
          limit: z.number().int().min(1).max(100).optional(),
        }),
        annotations: {
          readOnlyHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          const result = await trpc.recipes.getRecipesV2({
            includeAllFriends: args.includeFriends,
            folder: args.folder ?? "main",
            labels: args.labels,
            labelIntersection: args.labelIntersection,
            ratings: args.ratings,
            orderBy: args.orderBy ?? "title",
            orderDirection: args.orderDirection ?? "asc",
            offset: args.offset ?? 0,
            limit: args.limit ?? 50,
          });

          return {
            totalCount: result.totalCount,
            recipes: result.recipes.map((recipe) =>
              formatRecipeSummaryLite(recipe, userId),
            ),
          };
        }),
    );

    server.registerTool(
      "get_recipe",
      {
        title: "Get recipe",
        description:
          "Reads one full recipe, including ingredients, instructions, notes, labels, images, linked recipes and nutrition.",
        inputSchema: z.object({
          id: z.uuid().describe("The recipe ID"),
        }),
        annotations: {
          readOnlyHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          const recipe = await trpc.recipes.getRecipe({
            id: args.id,
          });

          return {
            recipe: formatRecipe(recipe, userId),
          };
        }),
    );

    server.registerTool(
      "get_recipes",
      {
        title: "Get recipes",
        description:
          "Reads several full recipes at once, including ingredients, instructions, notes, labels, images, linked recipes and nutrition. Use this instead of calling get_recipe many times.",
        inputSchema: z.object({
          ids: z.array(z.uuid()).min(1).max(MAX_RECIPE_IDS),
        }),
        annotations: {
          readOnlyHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          const recipes = await trpc.recipes.getRecipesByIds({
            ids: args.ids,
          });
          const foundIds = new Set(recipes.map((recipe) => recipe.id));

          return {
            recipes: recipes.map((recipe) => formatRecipe(recipe, userId)),
            notFoundIds: args.ids.filter((id) => !foundIds.has(id)),
          };
        }),
    );

    server.registerTool(
      "find_recipes_by_ingredients",
      {
        title: "Find recipes by ingredients",
        description:
          'Finds the user\'s recipes that use the given ingredients, for example to answer what the user can cook with what they have. Ingredient names are matched as whole words, so use the form most likely written in a recipe (e.g. "carrots" as well as "carrot"). Results are ordered by how many of the ingredients match.',
        inputSchema: z.object({
          includeFriends: includeFriendsSchema,
          ingredients: z
            .array(z.string().trim().min(1).max(100))
            .min(1)
            .max(20),
        }),
        annotations: {
          readOnlyHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          const result = await trpc.recipes.searchRecipesByIngredients({
            includeAllFriends: args.includeFriends,
            ingredients: args.ingredients,
          });

          return {
            results: result.results.map((entry) => ({
              recipe: formatRecipeSummaryLite(entry.recipe, userId),
              matchedIngredients: entry.matchedTerms,
            })),
          };
        }),
    );
  }

  if (scopes.includes("recipes:write")) {
    server.registerTool(
      "create_recipe",
      {
        title: "Create recipe",
        description: "Creates a new recipe in the user's recipe collection.",
        inputSchema: z.object({
          title: z.string().trim().min(1).max(RECIPE_TITLE_MAX_LENGTH),
          ...recipeFieldsShape,
          labels: labelTitlesSchema.optional(),
          imageUrls: imageUrlsSchema.optional(),
        }),
        annotations: {
          destructiveHint: false,
          openWorldHint: true,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          const labelIds = await getOrCreateLabelIdsByTitle(
            trpc,
            args.labels ?? [],
          );
          const { imageIds, failedImageUrls, skippedImageUrls } =
            await createRecipeImagesFromUrls(trpc, args.imageUrls ?? [], 0);

          const created = await trpc.recipes.createRecipe({
            title: args.title,
            description: args.description ?? "",
            yield: args.yield ?? "",
            activeTime: args.activeTime ?? "",
            totalTime: args.totalTime ?? "",
            source: args.source ?? "",
            url: args.url ?? "",
            notes: args.notes ?? "",
            ingredients: args.ingredients ?? "",
            instructions: args.instructions ?? "",
            rating: args.rating ?? null,
            lastMadeAt: args.lastMadeAt,
            folder: "main",
            labelIds,
            imageIds,
            linkedRecipeIds: args.linkedRecipeIds,
            ...toRecipeNutritionFields(args.nutrition),
          });

          const recipe = await trpc.recipes.getRecipe({
            id: created.id,
          });

          return {
            recipe: formatRecipe(recipe, userId),
            failedImageUrls,
            skippedImageUrls,
          };
        }),
    );

    server.registerTool(
      "update_recipe",
      {
        title: "Update recipe",
        description:
          "Changes fields of one of the user's recipes, or of a recipe that a friend shares with the user. The accessLevel from get_recipe says what the user can change: the owner everything, an editor everything except the folder, a viewer only their own labels, rating and last made date. Labels, rating and last made date are personal to each user. Only the fields you pass are changed. Passing labels replaces all labels on the recipe. Passing linkedRecipeIds replaces all linked recipes. Use imageIds to remove or reorder the current images, and addImageUrls to add new images after them.",
        inputSchema: z.object({
          id: z.uuid().describe("The recipe ID"),
          title: z
            .string()
            .trim()
            .min(1)
            .max(RECIPE_TITLE_MAX_LENGTH)
            .optional(),
          ...recipeFieldsShape,
          folder: folderSchema.optional(),
          labels: labelTitlesSchema.optional(),
          imageIds: z
            .array(z.uuid())
            .max(MULTIPLE_IMAGES_UNLOCKED_LIMIT)
            .optional()
            .describe(
              "IDs of the recipe's current images (from get_recipe) to keep, in the order to show them. Images not in this list are removed. Leave this out to keep all current images.",
            ),
          addImageUrls: imageUrlsSchema.optional(),
          expectedUpdatedAt: z.iso
            .datetime()
            .optional()
            .describe(
              "The updatedAt from get_recipe. Required for all changes except folder, labels, rating and last made date. The update is rejected if somebody changed the recipe since then.",
            ),
          expectedLinkedRecipeIds: z
            .array(z.uuid())
            .optional()
            .describe(
              "The IDs of the linkedRecipes from get_recipe. Required if you pass linkedRecipeIds. The update is rejected if the linked recipes were changed since then.",
            ),
        }),
        annotations: {
          destructiveHint: true,
          idempotentHint: false,
          openWorldHint: true,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          const {
            id,
            labels,
            rating,
            lastMadeAt,
            imageIds,
            addImageUrls,
            nutrition,
            folder,
            expectedUpdatedAt,
            expectedLinkedRecipeIds,
            ...content
          } = args;

          const existing = await trpc.recipes.getRecipe({ id });
          if (existing.accessLevel === "none") {
            throw new McpToolError(
              "You can only change your own recipes and recipes that a friend shares with you",
            );
          }
          const hasContentChange = Object.values({
            ...content,
            imageIds,
            addImageUrls,
            nutrition,
          }).some((value) => value !== undefined);
          if (existing.accessLevel === "viewer" && hasContentChange) {
            throw new McpToolError(
              "You can only change your own labels, rating and last made date on this recipe",
            );
          }
          if (hasContentChange && !expectedUpdatedAt) {
            throw new McpToolError(
              "Read the recipe with get_recipe, and pass its updatedAt as expectedUpdatedAt",
            );
          }
          if (content.linkedRecipeIds && !expectedLinkedRecipeIds) {
            throw new McpToolError(
              "Pass the IDs of the linkedRecipes from get_recipe as expectedLinkedRecipeIds",
            );
          }

          const existingImageIds = [...existing.recipeImages]
            .sort((a, b) => a.order - b.order)
            .map((recipeImage) => recipeImage.image.id);

          const keptImageIds = imageIds ?? existingImageIds;
          const unknownImageIds = keptImageIds.filter(
            (imageId) => !existingImageIds.includes(imageId),
          );
          if (unknownImageIds.length) {
            throw new McpToolError(
              `These image IDs are not on this recipe: ${unknownImageIds.join(", ")}`,
            );
          }

          const {
            imageIds: addedImageIds,
            failedImageUrls,
            skippedImageUrls,
          } = await createRecipeImagesFromUrls(
            trpc,
            addImageUrls ?? [],
            keptImageIds.length,
          );

          await trpc.recipes.updateRecipeV2({
            ...content,
            id,
            folder,
            rating,
            lastMadeAt,
            labelIds: labels
              ? await getOrCreateLabelIdsByTitle(trpc, labels)
              : undefined,
            imageIds:
              imageIds || addImageUrls
                ? [...keptImageIds, ...addedImageIds]
                : undefined,
            ...toRecipeNutritionFields(nutrition),
            expectedUpdatedAt,
            expectedLinkedRecipeIds,
          });

          const recipe = await trpc.recipes.getRecipe({ id });

          return {
            recipe: formatRecipe(recipe, userId),
            failedImageUrls,
            skippedImageUrls,
          };
        }),
    );

    server.registerTool(
      "delete_recipe",
      {
        title: "Delete recipe",
        description:
          "Permanently deletes one of the user's recipes. This cannot be undone. Friends who can see the recipe lose it too. Confirm with the user before you call this.",
        inputSchema: z.object({
          id: z.uuid().describe("The recipe ID"),
        }),
        annotations: {
          destructiveHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.recipes.deleteRecipe({
            id: args.id,
          });

          return {
            deletedRecipeId: args.id,
          };
        }),
    );

    server.registerTool(
      "delete_recipes",
      {
        title: "Delete recipes",
        description:
          "Permanently deletes several of the user's recipes at once. This cannot be undone. Friends who can see the recipes lose them too. Confirm with the user before you call this. IDs of recipes that do not exist or that belong to another user are ignored.",
        inputSchema: z.object({
          ids: z.array(z.uuid()).min(1).max(MAX_RECIPE_IDS),
        }),
        annotations: {
          destructiveHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.recipes.deleteRecipesByIds({
            ids: args.ids,
          });

          return {
            requestedRecipeIds: args.ids,
          };
        }),
    );

    server.registerTool(
      "import_recipe_from_url",
      {
        title: "Import recipe from URL",
        description:
          "Reads a recipe from a web page with RecipeSage's recipe importer and saves it to the user's collection. This uses the user's daily \"Autofill recipe from URL\" allowance. If the result has nutritionInfo, it is the nutrition text from the web page: read it, and set the recipe's nutrition fields with update_recipe.",
        inputSchema: z.object({
          url: z.url().describe("The web page that contains the recipe"),
          labels: labelTitlesSchema.optional(),
        }),
        annotations: {
          destructiveHint: false,
          openWorldHint: true,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          const clipResult = await trpc.clip.getRecipeFromUrl({
            url: args.url,
          });

          if (!isRecipeRecognitionSuccess(clipResult.recipe)) {
            throw new McpToolError("Could not find a recipe on that web page");
          }

          const labelIds = await getOrCreateLabelIdsByTitle(
            trpc,
            args.labels ?? [],
          );
          const { imageIds } = await createRecipeImagesFromUrls(
            trpc,
            clipResult.images.slice(0, 1),
            0,
          );

          const clipped = clipResult.recipe;
          const created = await trpc.recipes.createRecipe({
            title: clipped.title.slice(0, RECIPE_TITLE_MAX_LENGTH),
            description: clipped.description ?? "",
            yield: clipped.yield ?? "",
            activeTime: clipped.activeTime ?? "",
            totalTime: clipped.totalTime ?? "",
            source: clipped.source ?? "",
            url: clipped.url || args.url,
            notes: clipped.notes ?? "",
            ingredients: clipped.ingredients ?? "",
            instructions: clipped.instructions ?? "",
            rating: null,
            folder: "main",
            labelIds,
            imageIds,
          });

          const recipe = await trpc.recipes.getRecipe({
            id: created.id,
          });

          return {
            recipe: formatRecipe(recipe, userId),
            nutritionInfo: clipped.nutritionInfo ?? null,
          };
        }),
    );
  }
};
