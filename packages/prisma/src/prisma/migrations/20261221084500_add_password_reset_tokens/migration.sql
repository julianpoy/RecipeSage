-- CreateTable
CREATE TABLE "PasswordResetTokens" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" VARCHAR(255) NOT NULL,
    "expires" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetTokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetTokens_tokenHash_key" ON "PasswordResetTokens"("tokenHash");

-- CreateIndex
CREATE INDEX "PasswordResetTokens_userId_idx" ON "PasswordResetTokens"("userId");

-- CreateIndex
CREATE INDEX "PasswordResetTokens_expires_idx" ON "PasswordResetTokens"("expires");

-- AddForeignKey
ALTER TABLE "PasswordResetTokens" ADD CONSTRAINT "PasswordResetTokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
