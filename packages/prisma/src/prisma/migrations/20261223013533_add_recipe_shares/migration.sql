-- CreateEnum
CREATE TYPE "RecipeShareType" AS ENUM ('ALL_RECIPES', 'LABEL', 'RECIPE');

-- CreateEnum
CREATE TYPE "RecipeShareAccessLevel" AS ENUM ('VIEWER', 'EDITOR');

-- AlterTable
ALTER TABLE "Friendships" ADD COLUMN     "sharesFriendsOnlyItems" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "RecipeShares" (
    "id" UUID NOT NULL,
    "ownerUserId" UUID NOT NULL,
    "recipientUserId" UUID NOT NULL,
    "type" "RecipeShareType" NOT NULL,
    "recipeId" UUID,
    "labelId" UUID,
    "accessLevel" "RecipeShareAccessLevel" NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecipeShares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecipePersonalDetails" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "recipeId" UUID NOT NULL,
    "rating" INTEGER,
    "lastMadeAt" DATE,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecipePersonalDetails_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RecipeShares_ownerUserId_recipientUserId_idx" ON "RecipeShares"("ownerUserId", "recipientUserId");

-- CreateIndex
CREATE INDEX "RecipeShares_recipeId_idx" ON "RecipeShares"("recipeId");

-- CreateIndex
CREATE INDEX "RecipeShares_labelId_idx" ON "RecipeShares"("labelId");

-- CreateIndex
CREATE UNIQUE INDEX "RecipeShares_recipientUserId_recipeId_key" ON "RecipeShares"("recipientUserId", "recipeId");

-- CreateIndex
CREATE UNIQUE INDEX "RecipeShares_recipientUserId_labelId_key" ON "RecipeShares"("recipientUserId", "labelId");

-- CreateIndex
CREATE INDEX "RecipePersonalDetails_recipeId_idx" ON "RecipePersonalDetails"("recipeId");

-- CreateIndex
CREATE UNIQUE INDEX "RecipePersonalDetails_userId_recipeId_key" ON "RecipePersonalDetails"("userId", "recipeId");

-- AddForeignKey
ALTER TABLE "RecipeShares" ADD CONSTRAINT "RecipeShares_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "Users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeShares" ADD CONSTRAINT "RecipeShares_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "Users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeShares" ADD CONSTRAINT "RecipeShares_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeShares" ADD CONSTRAINT "RecipeShares_labelId_fkey" FOREIGN KEY ("labelId") REFERENCES "Labels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipePersonalDetails" ADD CONSTRAINT "RecipePersonalDetails_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipePersonalDetails" ADD CONSTRAINT "RecipePersonalDetails_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeShares" ADD CONSTRAINT "RecipeShares_ownerUserId_recipientUserId_fkey" FOREIGN KEY ("ownerUserId", "recipientUserId") REFERENCES "Friendships"("userId", "friendId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeShares" ADD CONSTRAINT "RecipeShares_recipientUserId_ownerUserId_fkey" FOREIGN KEY ("recipientUserId", "ownerUserId") REFERENCES "Friendships"("userId", "friendId") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX "RecipeShares_all_recipes_key" ON "RecipeShares"("ownerUserId", "recipientUserId") WHERE "type" = 'ALL_RECIPES';

ALTER TABLE "RecipeShares" ADD CONSTRAINT "RecipeShares_type_matches_target" CHECK (
    ("type" = 'ALL_RECIPES' AND "recipeId" IS NULL AND "labelId" IS NULL)
    OR ("type" = 'LABEL' AND "labelId" IS NOT NULL AND "recipeId" IS NULL)
    OR ("type" = 'RECIPE' AND "recipeId" IS NOT NULL AND "labelId" IS NULL)
);
