-- CreateEnum
CREATE TYPE "PrintTokenResourceType" AS ENUM ('RECIPE', 'MEAL_PLAN', 'SHOPPING_LIST');

-- CreateTable
CREATE TABLE "PrintTokens" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" VARCHAR(255) NOT NULL,
    "resourceType" "PrintTokenResourceType" NOT NULL,
    "resourceId" UUID NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrintTokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PrintTokens_tokenHash_key" ON "PrintTokens"("tokenHash");

-- CreateIndex
CREATE INDEX "PrintTokens_userId_idx" ON "PrintTokens"("userId");

-- CreateIndex
CREATE INDEX "PrintTokens_expiresAt_idx" ON "PrintTokens"("expiresAt");

-- AddForeignKey
ALTER TABLE "PrintTokens" ADD CONSTRAINT "PrintTokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
