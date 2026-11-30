-- CreateTable
CREATE TABLE "OAuthRecords" (
    "id" VARCHAR(255) NOT NULL,
    "model" VARCHAR(64) NOT NULL,
    "payload" TEXT NOT NULL,
    "grantId" VARCHAR(255),
    "uid" VARCHAR(255),
    "userId" UUID,
    "clientId" TEXT,
    "clientName" VARCHAR(255),
    "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "expiresAt" TIMESTAMPTZ(6),
    "consumedAt" TIMESTAMPTZ(6),
    "lastUsedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "OAuthRecords_pkey" PRIMARY KEY ("model","id")
);

-- CreateTable
CREATE TABLE "PersonalAccessTokens" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "tokenHash" VARCHAR(255) NOT NULL,
    "scopes" TEXT[],
    "expiresAt" TIMESTAMPTZ(6),
    "lastUsedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "PersonalAccessTokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OAuthRecords_grantId_idx" ON "OAuthRecords"("grantId");

-- CreateIndex
CREATE INDEX "OAuthRecords_model_uid_idx" ON "OAuthRecords"("model", "uid");

-- CreateIndex
CREATE INDEX "OAuthRecords_userId_model_idx" ON "OAuthRecords"("userId", "model");

-- CreateIndex
CREATE INDEX "OAuthRecords_expiresAt_idx" ON "OAuthRecords"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "PersonalAccessTokens_tokenHash_key" ON "PersonalAccessTokens"("tokenHash");

-- CreateIndex
CREATE INDEX "PersonalAccessTokens_userId_idx" ON "PersonalAccessTokens"("userId");

-- AddForeignKey
ALTER TABLE "OAuthRecords" ADD CONSTRAINT "OAuthRecords_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonalAccessTokens" ADD CONSTRAINT "PersonalAccessTokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
