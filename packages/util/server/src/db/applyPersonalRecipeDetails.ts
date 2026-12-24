interface RecipeWithPersonalDetails {
  userId: string;
  rating: number | null;
  lastMadeAt: Date | null;
  recipePersonalDetails: {
    userId: string;
    rating: number | null;
    lastMadeAt: Date | null;
  }[];
  recipeLabels: {
    label: {
      userId: string;
    };
  }[];
}

// TODO(ratings-move): Simplify when the owner's rating and lastMadeAt are in RecipePersonalDetails
export const applyPersonalRecipeDetails = <T extends RecipeWithPersonalDetails>(
  { recipePersonalDetails, ...recipe }: T,
  userId: string | undefined,
) => {
  const personalDetails =
    recipe.userId === userId
      ? recipe
      : recipePersonalDetails.find((details) => details.userId === userId);

  return {
    ...recipe,
    rating: personalDetails?.rating ?? null,
    lastMadeAt: personalDetails?.lastMadeAt ?? null,
    recipeLabels: recipe.recipeLabels.filter(
      (recipeLabel) => recipeLabel.label.userId === userId,
    ),
  };
};
