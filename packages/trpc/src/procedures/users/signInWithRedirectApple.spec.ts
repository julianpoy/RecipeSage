import { prisma } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import crypto from "node:crypto";
import { anonymousTrpc, test } from "../../testutils";
import {
  REDIRECT_APPLE_AUTH_CODE_HMAC_PREFIX,
  config,
  encryptRedirectAppleRefreshToken,
} from "@recipesage/util/server/general";

const TEST_SECRET = "test-apple-private-key";
const TEST_VERIFIER = "test-pkce-verifier";

const challengeFor = (verifier: string) =>
  crypto.createHash("sha256").update(verifier).digest("base64url");

const makeCode = (
  payload: {
    email: string;
    name: string;
    allowRegistration: boolean;
    exp: number;
    codeChallenge?: string;
    appleUserId?: string;
    encryptedAppleRefreshToken?: string;
  },
  secret = TEST_SECRET,
) => {
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const hmac = crypto
    .createHmac("sha256", secret)
    .update(REDIRECT_APPLE_AUTH_CODE_HMAC_PREFIX + payloadB64)
    .digest("hex");
  return `${payloadB64}.${hmac}`;
};

describe("signInWithRedirectApple", () => {
  const createdEmails: string[] = [];

  beforeEach(() => {
    config.passwordReset.useLegacyLinks = false;
  });

  afterEach(async () => {
    if (createdEmails.length === 0) return;
    await prisma.user.deleteMany({
      where: {
        email: {
          in: createdEmails.splice(0, createdEmails.length),
        },
      },
    });
  });

  describe("success", () => {
    test("returns a session for an existing user even when allowRegistration is false", async () => {
      const email = faker.internet.email().toLowerCase();
      const created = await prisma.user.create({
        data: {
          name: faker.person.fullName(),
          email,
        },
      });
      createdEmails.push(email);

      const response = await anonymousTrpc.users.signInWithRedirectApple({
        code: makeCode({
          email,
          name: "Test",
          allowRegistration: false,
          exp: Date.now() + 60_000,
          codeChallenge: challengeFor(TEST_VERIFIER),
        }),
        codeVerifier: TEST_VERIFIER,
      });

      expect(response.userId).toEqual(created.id);
      expect(response.email).toEqual(email);

      const session = await prisma.session.findFirst({
        where: { token: response.token },
      });
      expect(session?.userId).toEqual(created.id);

      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: created.id },
      });
      expect(updated.emailVerifiedAt).not.toBeNull();
    });

    test("creates a new user when the email is unknown and allowRegistration is true", async () => {
      const email = faker.internet.email().toLowerCase();
      createdEmails.push(email);

      const response = await anonymousTrpc.users.signInWithRedirectApple({
        code: makeCode({
          email,
          name: "New User",
          allowRegistration: true,
          exp: Date.now() + 60_000,
          codeChallenge: challengeFor(TEST_VERIFIER),
        }),
        codeVerifier: TEST_VERIFIER,
      });

      expect(response.email).toEqual(email);
      const user = await prisma.user.findUnique({
        where: { email },
      });
      expect(user?.id).toEqual(response.userId);
      expect(user?.name).toEqual("New User");
    });

    test("normalizes the email to lowercase", async () => {
      const lower = faker.internet.email().toLowerCase();
      createdEmails.push(lower);

      const response = await anonymousTrpc.users.signInWithRedirectApple({
        code: makeCode({
          email: lower.toUpperCase(),
          name: "Test",
          allowRegistration: true,
          exp: Date.now() + 60_000,
          codeChallenge: challengeFor(TEST_VERIFIER),
        }),
        codeVerifier: TEST_VERIFIER,
      });

      expect(response.email).toEqual(lower);
    });

    test("stores the decrypted Apple refresh token for the user", async () => {
      const email = faker.internet.email().toLowerCase();
      createdEmails.push(email);

      const response = await anonymousTrpc.users.signInWithRedirectApple({
        code: makeCode({
          email,
          name: "Test",
          allowRegistration: true,
          exp: Date.now() + 60_000,
          codeChallenge: challengeFor(TEST_VERIFIER),
          appleUserId: "apple-user-id",
          encryptedAppleRefreshToken:
            encryptRedirectAppleRefreshToken("test-refresh-token"),
        }),
        codeVerifier: TEST_VERIFIER,
      });

      const appleAuthToken = await prisma.appleAuthToken.findFirst({
        where: { userId: response.userId },
      });
      expect(appleAuthToken?.clientId).toEqual("com.recipesage.service");
      expect(appleAuthToken?.appleUserId).toEqual("apple-user-id");
      expect(appleAuthToken?.refreshToken).toEqual("test-refresh-token");
    });

    test("signs in to an account with a password when the email is verified", async ({
      user,
    }) => {
      await prisma.user.update({
        where: { id: user.id },
        data: { emailVerifiedAt: new Date() },
      });
      const response = await anonymousTrpc.users.signInWithRedirectApple({
        code: makeCode({
          email: user.email,
          name: "Test",
          allowRegistration: true,
          exp: Date.now() + 60_000,
          codeChallenge: challengeFor(TEST_VERIFIER),
        }),
        codeVerifier: TEST_VERIFIER,
      });

      expect(response.userId).toEqual(user.id);
    });

    test("signs in to an account with a password without verifying the email while legacy reset links are enabled", async ({
      user,
    }) => {
      config.passwordReset.useLegacyLinks = true;
      const response = await anonymousTrpc.users.signInWithRedirectApple({
        code: makeCode({
          email: user.email,
          name: "Test",
          allowRegistration: true,
          exp: Date.now() + 60_000,
          codeChallenge: challengeFor(TEST_VERIFIER),
        }),
        codeVerifier: TEST_VERIFIER,
      });

      expect(response.userId).toEqual(user.id);
      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.emailVerifiedAt).toBeNull();
    });

    test("marks the email of a new user as verified", async () => {
      const email = faker.internet.email().toLowerCase();
      createdEmails.push(email);
      await anonymousTrpc.users.signInWithRedirectApple({
        code: makeCode({
          email,
          name: "Test",
          allowRegistration: true,
          exp: Date.now() + 60_000,
          codeChallenge: challengeFor(TEST_VERIFIER),
        }),
        codeVerifier: TEST_VERIFIER,
      });

      const user = await prisma.user.findUniqueOrThrow({ where: { email } });
      expect(user.emailVerifiedAt).not.toBeNull();
    });
  });

  describe("error", () => {
    test("throws CONFLICT when the account has a password and the email is not verified", async ({
      user,
    }) => {
      await expect(
        anonymousTrpc.users.signInWithRedirectApple({
          code: makeCode({
            email: user.email,
            name: "Test",
            allowRegistration: true,
            exp: Date.now() + 60_000,
            codeChallenge: challengeFor(TEST_VERIFIER),
          }),
          codeVerifier: TEST_VERIFIER,
        }),
      ).rejects.toMatchObject({ code: "CONFLICT" });

      expect(
        await prisma.session.count({ where: { userId: user.id } }),
      ).toEqual(0);
    });

    test("throws when the PKCE verifier does not match the challenge", async () => {
      const email = faker.internet.email().toLowerCase();

      await expect(
        anonymousTrpc.users.signInWithRedirectApple({
          code: makeCode({
            email,
            name: "Test",
            allowRegistration: true,
            exp: Date.now() + 60_000,
            codeChallenge: challengeFor("the-real-verifier"),
          }),
          codeVerifier: "a-different-verifier",
        }),
      ).rejects.toThrow("Invalid PKCE verifier");

      const user = await prisma.user.findUnique({ where: { email } });
      expect(user).toBeNull();
    });

    test("throws when the auth code carries no challenge", async () => {
      const email = faker.internet.email().toLowerCase();

      await expect(
        anonymousTrpc.users.signInWithRedirectApple({
          code: makeCode({
            email,
            name: "Test",
            allowRegistration: true,
            exp: Date.now() + 60_000,
          }),
          codeVerifier: TEST_VERIFIER,
        }),
      ).rejects.toThrow("Invalid auth code payload");

      const user = await prisma.user.findUnique({ where: { email } });
      expect(user).toBeNull();
    });

    test("throws when the auth code is malformed", async () => {
      await expect(
        anonymousTrpc.users.signInWithRedirectApple({
          code: "not-a-valid-code",
          codeVerifier: TEST_VERIFIER,
        }),
      ).rejects.toThrow("Invalid auth code format");
    });

    test("throws when the signature is invalid", async () => {
      const code = makeCode(
        {
          email: "x@example.com",
          name: "X",
          allowRegistration: true,
          exp: Date.now() + 60_000,
          codeChallenge: challengeFor(TEST_VERIFIER),
        },
        "wrong-secret",
      );

      await expect(
        anonymousTrpc.users.signInWithRedirectApple({
          code,
          codeVerifier: TEST_VERIFIER,
        }),
      ).rejects.toThrow("Invalid auth code signature");
    });

    test("throws when the auth code has expired", async () => {
      const email = faker.internet.email().toLowerCase();

      await expect(
        anonymousTrpc.users.signInWithRedirectApple({
          code: makeCode({
            email,
            name: "Test",
            allowRegistration: true,
            exp: Date.now() - 1,
            codeChallenge: challengeFor(TEST_VERIFIER),
          }),
          codeVerifier: TEST_VERIFIER,
        }),
      ).rejects.toThrow("Auth code has expired");

      const user = await prisma.user.findUnique({
        where: { email },
      });
      expect(user).toBeNull();
    });

    test("throws NOT_FOUND and does not create a user when allowRegistration is false and the user does not exist", async () => {
      const email = faker.internet.email().toLowerCase();

      await expect(
        anonymousTrpc.users.signInWithRedirectApple({
          code: makeCode({
            email,
            name: "Test",
            allowRegistration: false,
            exp: Date.now() + 60_000,
            codeChallenge: challengeFor(TEST_VERIFIER),
          }),
          codeVerifier: TEST_VERIFIER,
        }),
      ).rejects.toThrow("An account with that email address was not found");

      const user = await prisma.user.findUnique({
        where: { email },
      });
      expect(user).toBeNull();
    });
  });
});
