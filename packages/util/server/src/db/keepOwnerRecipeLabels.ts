export const keepOwnerRecipeLabels = <
  T extends {
    userId: string;
    recipeLabels: {
      label: {
        userId: string;
      };
    }[];
  },
>(
  recipe: T,
): T => ({
  ...recipe,
  recipeLabels: recipe.recipeLabels.filter(
    (recipeLabel) => recipeLabel.label.userId === recipe.userId,
  ),
});
