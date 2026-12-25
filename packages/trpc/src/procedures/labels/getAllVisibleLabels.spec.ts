import { prisma } from "@recipesage/prisma";
import { labelFactory } from "@recipesage/util/server/general";
import { shareWithFriend, test } from "../../testutils";

describe("getAllVisibleLabels", () => {
  test("returns the caller's labels without the labels of friends", async ({
    trpc,
    user,
    user2,
  }) => {
    const label = await prisma.label.create({ data: labelFactory(user.id) });
    await prisma.label.create({ data: labelFactory(user2.id) });
    await shareWithFriend({
      ownerUserId: user2.id,
      recipientUserId: user.id,
    });

    const labels = await trpc.labels.getAllVisibleLabels();

    expect(labels.map(({ id }) => id)).toEqual([label.id]);
  });
});
