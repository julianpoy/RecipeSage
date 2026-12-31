import { prisma } from "@recipesage/prisma";
import type { Session, User } from "@recipesage/prisma";
import { faker } from "@faker-js/faker";
import {
  friendshipFactory,
  generatePasswordHash,
  labelFactory,
  recipeFactory,
  recipeShareFactory,
} from "@recipesage/util/server/general";
import { cleanLabelTitle } from "@recipesage/util/shared";
import { test as baseTest, expect } from "vitest";
import { appRouter } from "./index";
import { createCallerFactory } from "./trpc";

export const createCaller = createCallerFactory(appRouter);

export const uniqueHandle = () => `h${faker.string.numeric({ length: 23 })}`;

export const anonymousTrpc = createCaller({
  session: null,
  language: "",
  ip: null,
  appVersion: "development",
});

interface TrpcFixtures {
  user: User;
  user2: User;
  session: Session;
  session2: Session;
  trpc: ReturnType<typeof createCaller>;
  trpc2: ReturnType<typeof createCaller>;
}

export const test = baseTest.extend<TrpcFixtures>({
  // eslint-disable-next-line no-empty-pattern
  user: async ({}, use) => {
    const user = await createUser();
    await use(user);
    await prisma.user.deleteMany({ where: { id: user.id } });
  },
  // eslint-disable-next-line no-empty-pattern
  user2: async ({}, use) => {
    const user = await createUser();
    await use(user);
    await prisma.user.deleteMany({ where: { id: user.id } });
  },
  session: async ({ user }, use) => {
    const session = await createSession(user.id);
    await use(session);
  },
  session2: async ({ user2 }, use) => {
    const session = await createSession(user2.id);
    await use(session);
  },
  trpc: async ({ session }, use) => {
    await use(
      createCaller({
        session,
        language: "",
        ip: null,
        appVersion: "development",
      }),
    );
  },
  trpc2: async ({ session2 }, use) => {
    await use(
      createCaller({
        session: session2,
        language: "",
        ip: null,
        appVersion: "development",
      }),
    );
  },
});

export const createOlderAppCaller = (session: Session) =>
  createCaller({ session, language: "", ip: null, appVersion: undefined });

export async function createUser() {
  return prisma.user.create({
    data: {
      name: faker.person.fullName(),
      email: faker.internet.email().toLowerCase(),
      passwordHash:
        "SaVNC9ubXV8BHykB2wAD0mhxPwh/W7O7Rz+qRy/PeV+GeeakLzkv2TSghPQvLTe07b7TqxdsRUt39lC3RaaWmhORkVS9UbtEIh9dzvcbj9VzHA0ex0k97nv0lE56Jh6D6M5Laxe2BrkpiUibP3yCDCk75vCHtLGTZVjqtabTGheIs/QwiD72C7H+bK4QSL2RYSOEbB0wysNAC5nF8r1m36FB/DS5wEixOWiQH470H1s9yHODAALNag9Lom+It4P3cMSSa83mxPNvFOniEpuDDcI5W/Oxef/XiA3EhMLL8n4+CSV1Z891g65U7j7RIKSCjK1LbCvQ5JuS/jZCErNBW9472TXdGKGeYY6RTDgSBzqISyxlMCSRBsNjToWHJyPEyEbt0BTSjTkliB+0wSQpdzUiDDiJNrLVimAriH/AcU/eFvpU5YyyY1coY8Kc80LxKxP/p881Q0DABCmaRcDH+/1iEz3SoWNvSsw/Xq8u9LcgKCjccDoD8tKBDkMijS7TBPu9zJd2nUqblPO+KTGz7hVqh/u0VQ+xEdvRQuKSc+4OnUtQRVCAFQGB99hfXfQvffeGosNy3BABEuZkobaUgs8m8RTaRFGqy8qk6BYw1bk5I5KjjmA8GNOtNHlKQ+1EZO83pIKbG61Jfm93FJ6CsWji9fXsxaBsv+JNBhRgmUw=",
      passwordSalt:
        "dM4YXu5N5XY4c0LXnf30vtshh7dgsBYZ/5pZockgcJofPkWhMOplVAoWKhyqODZhO3mSUBqMqo3kXC2+7fOMt1NFB0Q1iRcJ4zaqAqdTenyjXu7rJ8WpgR1qnTcnpP8g/frQ+sk8Kcv49OC84R3v+FD8RrGm0rz8dDt7m7c/+Rw=",
      passwordVersion: 2,
    },
  });
}

export async function assignPassword(userId: string) {
  const password = faker.internet.password({ length: 12 });
  const passwordHashInfo = await generatePasswordHash(password);
  await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash: passwordHashInfo.hash,
      passwordSalt: passwordHashInfo.salt,
      passwordVersion: passwordHashInfo.version,
    },
  });

  return password;
}

export async function createAppAccess(userId: string) {
  await prisma.personalAccessToken.create({
    data: {
      userId,
      name: "Claude",
      tokenHash: faker.string.alphanumeric(64),
      scopes: ["recipes:read"],
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });
  await prisma.oAuthRecord.create({
    data: {
      model: "Grant",
      id: faker.string.alphanumeric(32),
      userId,
      payload: JSON.stringify({ accountId: userId }),
    },
  });
}

export async function countAppAccess(userId: string) {
  return {
    personalAccessTokens: await prisma.personalAccessToken.count({
      where: { userId },
    }),
    oAuthRecords: await prisma.oAuthRecord.count({ where: { userId } }),
  };
}

export async function enableProfileForUser(userId: string) {
  return prisma.user.update({
    where: { id: userId },
    data: { enableProfile: true },
  });
}

export async function createActiveSubscription(userId: string) {
  const nextYear = new Date();
  nextYear.setFullYear(nextYear.getFullYear() + 1);

  return prisma.userSubscription.create({
    data: {
      userId,
      name: "pyo-monthly",
      expires: nextYear,
    },
  });
}

export async function createSession(userId: string) {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  return prisma.session.create({
    data: {
      userId,
      token: faker.string.alphanumeric(40),
      type: "user",
      expires: tomorrow,
    },
  });
}

export async function createImage(userId: string) {
  return prisma.image.create({
    data: {
      userId,
      location: "https://example.com/image.jpg",
      key: faker.string.alphanumeric(20),
      json: {},
    },
  });
}

export async function createRecipeWithImage(userId: string) {
  const image = await createImage(userId);
  const recipe = await prisma.recipe.create({
    data: {
      ...recipeFactory(userId),
      recipeImages: {
        createMany: {
          data: [{ imageId: image.id, order: 0 }],
        },
      },
    },
  });

  return { image, recipe };
}

export async function createLabelledRecipeWithImage(userId: string) {
  const label = await prisma.label.create({
    data: labelFactory(userId),
  });
  const { image, recipe } = await createRecipeWithImage(userId);
  await prisma.recipeLabel.create({
    data: {
      recipeId: recipe.id,
      labelId: label.id,
    },
  });

  return { label, image, recipe };
}

export const legacyRecipeDate = new Date("2026-01-01T00:00:00.000Z");

export async function createLegacyRecipe(
  userId: string,
  labelIds: string[] = [],
  fromUserId?: string,
) {
  return prisma.recipe.create({
    data: {
      ...recipeFactory(userId),
      fromUserId,
      updatedAt: legacyRecipeDate,
      syncUpdatedAt: legacyRecipeDate,
      recipeLabels: {
        createMany: {
          data: labelIds.map((labelId) => ({ labelId })),
        },
      },
    },
  });
}

export async function createLabelWithCleanTitle(
  userId: string,
  labelGroupId?: string,
) {
  const label = labelFactory(userId);
  return prisma.label.create({
    data: {
      ...label,
      title: cleanLabelTitle(label.title),
      labelGroupId,
    },
  });
}

export async function createLabelGroupForUser(userId: string) {
  return prisma.labelGroup.create({
    data: {
      userId,
      title: faker.string.alphanumeric(10),
      warnWhenNotPresent: false,
    },
  });
}

export async function linkRecipesBothWays(
  recipeId: string,
  linkedRecipeId: string,
) {
  return prisma.recipeLink.createMany({
    data: [
      { recipeId, linkedRecipeId },
      { recipeId: linkedRecipeId, linkedRecipeId: recipeId },
    ],
  });
}

export async function getRecipeIdsWithChangedSyncUpdatedAt(
  trpc: ReturnType<typeof createCaller>,
) {
  const manifest = await trpc.recipes.getSyncRecipesManifestV1();
  return manifest
    .filter(([, syncUpdatedAt]) => syncUpdatedAt !== legacyRecipeDate.getTime())
    .map(([recipeId]) => recipeId)
    .sort();
}

export async function expectLegacyUpdatedAt(recipeId: string) {
  const recipe = await prisma.recipe.findUniqueOrThrow({
    where: { id: recipeId },
  });
  expect(recipe.updatedAt).toEqual(legacyRecipeDate);
}

export async function createFriendship(userIdA: string, userIdB: string) {
  await prisma.friendship.createMany({
    data: friendshipFactory(userIdA, userIdB),
  });
}

export async function createLabelledRecipe(userId: string) {
  const label = await prisma.label.create({ data: labelFactory(userId) });
  const recipe = await createLegacyRecipe(userId, [label.id]);
  return { label, recipe };
}

export async function shareWithFriend(
  args: Parameters<typeof recipeShareFactory>[0],
) {
  await createFriendship(args.ownerUserId, args.recipientUserId);
  return prisma.recipeShare.create({
    data: recipeShareFactory(args),
  });
}

export async function addPersonalRecipeData(userId: string, recipeId: string) {
  const label = await prisma.label.create({
    data: {
      ...labelFactory(userId),
      recipeLabels: {
        create: {
          recipeId,
        },
      },
    },
  });
  await prisma.recipePersonalDetails.create({
    data: {
      userId,
      recipeId,
      rating: 2,
    },
  });
  return label;
}

export async function countPersonalRecipeData(
  userId: string,
  recipeId: string,
) {
  const [labelCount, detailsCount] = await Promise.all([
    prisma.recipeLabel.count({
      where: { recipeId, label: { userId } },
    }),
    prisma.recipePersonalDetails.count({
      where: { recipeId, userId },
    }),
  ]);
  return labelCount + detailsCount;
}

export async function expectRecipeNotSharedWith(
  trpc: ReturnType<typeof createCaller>,
  recipeId: string,
) {
  const { accessLevel } = await trpc.recipes.getRecipe({ id: recipeId });
  expect(accessLevel).toEqual("PUBLIC");

  const { recipes } = await trpc.recipes.getRecipes({
    folder: "main",
    orderBy: "title",
    orderDirection: "asc",
    offset: 0,
    limit: 10,
    includeAllFriends: true,
  });
  expect(recipes.map(({ id }) => id)).not.toContain(recipeId);
}
