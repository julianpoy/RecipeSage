import { z } from "zod";

export interface SessionDTO {
  token: string;
  userId: string;
  email: string;
  isNewUser?: boolean;
  passwordConfirmationToken?: string;
}

export const sessionDTOSchema = z.object({
  token: z.string(),
  userId: z.uuid(),
  email: z.string(),
  isNewUser: z.boolean().optional(),
  passwordConfirmationToken: z.string().optional(),
});

const _checkSchemaSatisfiesType = {} as z.infer<
  typeof sessionDTOSchema
> satisfies SessionDTO;
const _checkTypeSatisfiesSchema = {} as SessionDTO satisfies z.infer<
  typeof sessionDTOSchema
>;
