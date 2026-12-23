import { Prisma, prisma } from "@recipesage/prisma";
import { convertPrismaDateToDatestampNullable } from "./convertPrismaDateToDatestamp";

export const getRecipePersonalDetailsById = async (
  userId: string,
  recipeIds: string[],
  tx: Prisma.TransactionClient = prisma,
) => {
  const personalDetails = await tx.recipePersonalDetails.findMany({
    where: {
      userId,
      recipeId: {
        in: recipeIds,
      },
    },
    select: {
      recipeId: true,
      rating: true,
      lastMadeAt: true,
    },
  });

  return new Map(
    personalDetails.map((details) => [
      details.recipeId,
      convertPrismaDateToDatestampNullable(details, "lastMadeAt"),
    ]),
  );
};
