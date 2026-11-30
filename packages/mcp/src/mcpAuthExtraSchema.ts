import { z } from "zod";

export const mcpAuthExtraSchema = z.object({
  userId: z.uuid(),
  ip: z.string().nullable(),
  language: z.string(),
});
