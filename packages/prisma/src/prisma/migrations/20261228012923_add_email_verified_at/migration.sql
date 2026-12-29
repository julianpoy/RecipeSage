BEGIN;

SET LOCAL lock_timeout = '5s';

ALTER TABLE "PasswordResetTokens" ADD COLUMN "email" VARCHAR(255);

ALTER TABLE "Users" ADD COLUMN "emailVerifiedAt" TIMESTAMPTZ(6);

COMMIT;

UPDATE "PasswordResetTokens" SET "email" = "Users"."email" FROM "Users" WHERE "Users"."id" = "PasswordResetTokens"."userId";

UPDATE "Users" SET "emailVerifiedAt" = CURRENT_TIMESTAMP WHERE "passwordHash" IS NULL;
