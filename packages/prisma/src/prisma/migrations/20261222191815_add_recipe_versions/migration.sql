-- CreateEnum
CREATE TYPE "RecipeVersionSection" AS ENUM ('TITLE', 'DESCRIPTION', 'YIELD', 'ACTIVE_TIME', 'TOTAL_TIME', 'SOURCE', 'URL', 'INGREDIENTS', 'INSTRUCTIONS', 'NOTES', 'NUTRITION', 'IMAGES');

-- CreateTable
CREATE TABLE "RecipeVersions" (
    "id" UUID NOT NULL,
    "recipeId" UUID NOT NULL,
    "changedByUserId" UUID,
    "replacedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changedSections" "RecipeVersionSection"[],
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT NOT NULL,
    "yield" TEXT NOT NULL,
    "activeTime" TEXT NOT NULL,
    "totalTime" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "notes" TEXT NOT NULL,
    "ingredients" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "nutritionServingSize" TEXT,
    "nutritionCalories" DOUBLE PRECISION,
    "nutritionTotalFat" DOUBLE PRECISION,
    "nutritionSaturatedFat" DOUBLE PRECISION,
    "nutritionTransFat" DOUBLE PRECISION,
    "nutritionPolyunsaturatedFat" DOUBLE PRECISION,
    "nutritionMonounsaturatedFat" DOUBLE PRECISION,
    "nutritionCholesterol" DOUBLE PRECISION,
    "nutritionSodium" DOUBLE PRECISION,
    "nutritionTotalCarbs" DOUBLE PRECISION,
    "nutritionDietaryFiber" DOUBLE PRECISION,
    "nutritionTotalSugars" DOUBLE PRECISION,
    "nutritionAddedSugars" DOUBLE PRECISION,
    "nutritionProtein" DOUBLE PRECISION,
    "nutritionVitaminD" DOUBLE PRECISION,
    "nutritionCalcium" DOUBLE PRECISION,
    "nutritionIron" DOUBLE PRECISION,
    "nutritionPotassium" DOUBLE PRECISION,
    "nutritionOtherDetails" TEXT,

    CONSTRAINT "RecipeVersions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecipeVersionImages" (
    "id" UUID NOT NULL,
    "recipeVersionId" UUID NOT NULL,
    "imageId" UUID NOT NULL,
    "order" INTEGER NOT NULL,

    CONSTRAINT "RecipeVersionImages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RecipeVersions_recipeId_replacedAt_idx" ON "RecipeVersions"("recipeId", "replacedAt" DESC);

-- CreateIndex
CREATE INDEX "RecipeVersions_replacedAt_idx" ON "RecipeVersions"("replacedAt");

-- CreateIndex
CREATE INDEX "RecipeVersions_changedByUserId_idx" ON "RecipeVersions"("changedByUserId");

-- CreateIndex
CREATE INDEX "RecipeVersionImages_recipeVersionId_idx" ON "RecipeVersionImages"("recipeVersionId");

-- CreateIndex
CREATE INDEX "RecipeVersionImages_imageId_idx" ON "RecipeVersionImages"("imageId");

-- AddForeignKey
ALTER TABLE "RecipeVersions" ADD CONSTRAINT "RecipeVersions_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeVersions" ADD CONSTRAINT "RecipeVersions_changedByUserId_fkey" FOREIGN KEY ("changedByUserId") REFERENCES "Users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeVersionImages" ADD CONSTRAINT "RecipeVersionImages_recipeVersionId_fkey" FOREIGN KEY ("recipeVersionId") REFERENCES "RecipeVersions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeVersionImages" ADD CONSTRAINT "RecipeVersionImages_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "Images"("id") ON DELETE CASCADE ON UPDATE CASCADE;
