import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { prisma, User } from "@recipesage/prisma";
import { shouldSaveRecipeVersion } from "./shouldSaveRecipeVersion";
import { userFactory } from "../general/factories";

describe("shouldSaveRecipeVersion", () => {
  let editor: User;
  let owner: User;

  beforeEach(async () => {
    editor = await prisma.user.create({ data: userFactory() });
    owner = await prisma.user.create({ data: userFactory() });
  });

  afterEach(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [editor.id, owner.id] } },
    });
  });

  const makeContributor = (userId: string) =>
    prisma.userSubscription.create({
      data: {
        userId,
        name: "pyo-monthly",
        expires: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });

  const shouldSave = () =>
    shouldSaveRecipeVersion({ editorUserId: editor.id, ownerUserId: owner.id });

  it("returns true when only the editor is a contributor", async () => {
    await makeContributor(editor.id);

    expect(await shouldSave()).toEqual(true);
  });

  it("returns true when only the owner is a contributor", async () => {
    await makeContributor(owner.id);

    expect(await shouldSave()).toEqual(true);
  });

  it("returns false when neither is a contributor", async () => {
    expect(await shouldSave()).toEqual(false);
  });
});
