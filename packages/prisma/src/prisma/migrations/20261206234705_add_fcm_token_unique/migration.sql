DELETE FROM "FCMTokens" a
USING "FCMTokens" b
WHERE a."token" = b."token"
  AND (a."updatedAt", a."id") < (b."updatedAt", b."id");

-- CreateIndex
CREATE UNIQUE INDEX "FCMTokens_token_key" ON "FCMTokens"("token");
