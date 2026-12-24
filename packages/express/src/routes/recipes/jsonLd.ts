import cors from "cors";
import { z } from "zod";
import { prisma, recipeSummary } from "@recipesage/prisma";
import { NotFoundError } from "../../errors";
import { AuthenticationEnforcement } from "../../authenticationEnforcement";
import { defineHandler } from "../../defineHandler";
import {
  recipeToJSONLD,
  sortRecipeImages,
} from "@recipesage/util/server/general";
import { convertPrismaRecipeSummaryToRecipeSummary } from "@recipesage/util/server/db";
import { decodeBasicHtmlEntities } from "@recipesage/util/shared";

const schema = {
  params: z.object({
    recipeId: z.uuid(),
  }),
};

export const recipesJsonLdHandler = defineHandler(
  {
    schema,
    authentication: AuthenticationEnforcement.None,
    beforeHandlers: [cors()],
  },
  async (req) => {
    const recipe = await prisma.recipe.findUnique({
      where: {
        id: req.params.recipeId,
      },
      ...recipeSummary,
    });

    if (!recipe) {
      throw new NotFoundError("Recipe not found");
    }

    const sorted = sortRecipeImages(
      convertPrismaRecipeSummaryToRecipeSummary(recipe, recipe.userId),
    );

    return {
      statusCode: 200,
      data: recipeToJSONLD({
        ...sorted,
        ingredients: decodeBasicHtmlEntities(sorted.ingredients),
        instructions: decodeBasicHtmlEntities(sorted.instructions),
        notes: decodeBasicHtmlEntities(sorted.notes),
      }),
    };
  },
);
