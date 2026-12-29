import { describe, it, expect, afterEach } from "vitest";
import { prisma, Prisma } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import { createSsoSession } from "./createSsoSession";
import { generatePasswordHash } from "./generatePasswordHash";
import { generateSession, SessionType } from "./generateSession";
import { userFactory } from "../factories";

describe("createSsoSession", () => {
  const cleanupIds: string[] = [];

  afterEach(async () => {
    await prisma.user.deleteMany({ where: { id: { in: cleanupIds } } });
    cleanupIds.length = 0;
  });

  const createUser = async (data: Partial<Prisma.UserCreateInput> = {}) => {
    const user = await prisma.user.create({
      data: {
        ...userFactory(),
        email: faker.internet.email().toLowerCase(),
        passwordHash: null,
        passwordSalt: null,
        passwordVersion: null,
        ...data,
      },
    });
    cleanupIds.push(user.id);
    await generateSession(user.id, SessionType.User);
    await prisma.personalAccessToken.create({
      data: {
        userId: user.id,
        name: "Claude",
        tokenHash: faker.string.alphanumeric(64),
        scopes: ["recipes:read"],
      },
    });
    return user;
  };

  const createPasswordData = async () => {
    const { hash, salt, version } = await generatePasswordHash(
      faker.internet.password({ length: 12 }),
    );
    return {
      passwordHash: hash,
      passwordSalt: salt,
      passwordVersion: version,
    };
  };

  const signIn = (email: string) =>
    createSsoSession({
      email,
      name: "Test",
      allowRegistration: true,
      authType: "google",
    });

  const getState = async (userId: string) => ({
    user: await prisma.user.findUniqueOrThrow({ where: { id: userId } }),
    sessionCount: await prisma.session.count({ where: { userId } }),
    tokenCount: await prisma.personalAccessToken.count({ where: { userId } }),
  });

  it("creates new accounts with a verified email", async () => {
    const session = await signIn(faker.internet.email());
    if (!session) throw new Error("session missing");
    cleanupIds.push(session.userId);

    const { user } = await getState(session.userId);
    expect(session.isNewUser).toEqual(true);
    expect(session.passwordConfirmationToken).toBeUndefined();
    expect(user.emailVerifiedAt).not.toBeNull();
  });

  it("asks for the password when the email of a password account is not verified", async () => {
    const created = await createUser(await createPasswordData());

    const session = await signIn(created.email);

    const { user, sessionCount, tokenCount } = await getState(created.id);
    expect(session?.passwordConfirmationToken).toBeTruthy();
    expect(user.emailVerifiedAt).toBeNull();
    expect(user.passwordHash).toEqual(created.passwordHash);
    expect(sessionCount).toEqual(2);
    expect(tokenCount).toEqual(1);
  });

  it("does not ask for the password when the email is verified", async () => {
    const created = await createUser({
      ...(await createPasswordData()),
      emailVerifiedAt: new Date(),
    });

    const session = await signIn(created.email);

    const { user, sessionCount, tokenCount } = await getState(created.id);
    expect(session?.passwordConfirmationToken).toBeUndefined();
    expect(user.passwordHash).toEqual(created.passwordHash);
    expect(sessionCount).toEqual(2);
    expect(tokenCount).toEqual(1);
  });

  it("removes earlier access when an account without a password has an unverified email", async () => {
    const created = await createUser();

    const session = await signIn(created.email);

    const { user, sessionCount, tokenCount } = await getState(created.id);
    expect(session?.passwordConfirmationToken).toBeUndefined();
    expect(user.emailVerifiedAt).not.toBeNull();
    expect(sessionCount).toEqual(1);
    expect(tokenCount).toEqual(0);
  });

  it("returns nothing for an unknown email when registration is not allowed", async () => {
    const email = faker.internet.email().toLowerCase();

    const session = await createSsoSession({
      email,
      name: "Test",
      allowRegistration: false,
      authType: "apple",
    });

    expect(session).toBeUndefined();
    expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
  });
});
