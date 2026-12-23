type WithOwnedLabels = {
  userId: string;
  recipeLabels: {
    label: {
      userId: string;
    };
  }[];
};

export const keepOwnerRecipeLabels = <T extends WithOwnedLabels>(
  recipe: T,
): T => ({
  ...recipe,
  recipeLabels: recipe.recipeLabels.filter(
    (recipeLabel) => recipeLabel.label.userId === recipe.userId,
  ),
});
