import { Capabilities } from "@recipesage/util/shared";
import { userHasCapability } from "../../capabilities";

export const shouldSaveRecipeVersion = async ({
  editorUserId,
  ownerUserId,
}: {
  editorUserId: string;
  ownerUserId: string;
}) => {
  const editorHasVersionHistory = await userHasCapability(
    editorUserId,
    Capabilities.RecipeVersionHistory,
  );
  if (editorHasVersionHistory || editorUserId === ownerUserId) {
    return editorHasVersionHistory;
  }

  return userHasCapability(ownerUserId, Capabilities.RecipeVersionHistory);
};
