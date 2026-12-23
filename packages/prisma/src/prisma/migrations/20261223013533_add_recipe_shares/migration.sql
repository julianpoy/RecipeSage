-- CreateEnum
CREATE TYPE "RecipeShareType" AS ENUM ('ALL_RECIPES', 'LABEL', 'RECIPE');

-- CreateTable
CREATE TABLE "RecipeShares" (
    "id" UUID NOT NULL,
    "ownerUserId" UUID NOT NULL,
    "recipientUserId" UUID NOT NULL,
    "type" "RecipeShareType" NOT NULL,
    "recipeId" UUID,
    "labelId" UUID,
    "canEdit" BOOLEAN NOT NULL DEFAULT false,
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

INSERT INTO "RecipeShares" ("id", "ownerUserId", "recipientUserId", "type", "recipeId", "labelId")
SELECT gen_random_uuid(), shares."ownerUserId", shares."recipientUserId", shares."type", shares."recipeId", shares."labelId"
FROM (
    SELECT DISTINCT
        items."userId" AS "ownerUserId",
        outgoing."friendId" AS "recipientUserId",
        CASE items."type"
            WHEN 'all-recipes' THEN 'ALL_RECIPES'::"RecipeShareType"
            WHEN 'label' THEN 'LABEL'::"RecipeShareType"
            ELSE 'RECIPE'::"RecipeShareType"
        END AS "type",
        recipes."id" AS "recipeId",
        labels."id" AS "labelId"
    FROM "ProfileItems" items
    JOIN "Users" users ON users."id" = items."userId" AND users."enableProfile"
    JOIN "Friendships" outgoing ON outgoing."userId" = items."userId"
    JOIN "Friendships" incoming ON incoming."userId" = outgoing."friendId" AND incoming."friendId" = outgoing."userId"
    LEFT JOIN "Recipes" recipes ON items."type" = 'recipe' AND recipes."id" = items."recipeId" AND recipes."userId" = items."userId"
    LEFT JOIN "Labels" labels ON items."type" = 'label' AND labels."id" = items."labelId" AND labels."userId" = items."userId"
    WHERE items."visibility" = 'friends-only'
        AND outgoing."friendId" <> items."userId"
        AND (
            items."type" = 'all-recipes'
            OR recipes."id" IS NOT NULL
            OR labels."id" IS NOT NULL
        )
) shares;

DELETE FROM "ProfileItems" WHERE "visibility" = 'friends-only';
