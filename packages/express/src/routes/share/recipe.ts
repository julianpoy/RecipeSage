import { prisma, recipeSummary } from "@recipesage/prisma";
import { z } from "zod";
import { NotFoundError } from "../../errors";
import { AuthenticationEnforcement } from "../../authenticationEnforcement";
import { defineHandler } from "../../defineHandler";
import {
  config,
  getAppUrl,
  resolveStorageLocationToPublicUrl,
  sanitizeRemoveHtmlFromString,
  sortRecipeImages,
} from "@recipesage/util/server/general";
import { convertPrismaRecipeSummaryToRecipeSummary } from "@recipesage/util/server/db";

const schema = {
  params: z.object({
    recipeId: z.uuid(),
  }),
};

export const shareRecipeHandler = defineHandler(
  {
    schema,
    authentication: AuthenticationEnforcement.None,
  },
  async (req, res) => {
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
      convertPrismaRecipeSummaryToRecipeSummary(recipe, undefined),
    );
    const imageLocation = sorted.recipeImages[0]?.image.location;
    const image = imageLocation
      ? resolveStorageLocationToPublicUrl(imageLocation)
      : undefined;

    const appuiOrigin = config.appUi.baseUrl;
    const shareURL = `${appuiOrigin}/api/share/recipe/${sorted.id}`;
    const redirectURL = getAppUrl(`/recipe/${sorted.id}`);

    res.render("recipe-share", {
      recipe: {
        id: sorted.id,
        title: sorted.title,
        description: sanitizeRemoveHtmlFromString(sorted.description),
        image,
      },
      shareURL,
      redirectURL,
    });
  },
);
