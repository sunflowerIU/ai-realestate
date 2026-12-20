import { z } from "zod";
import { passwordSchema } from "../../../auth/schemas/password.schema.js";

export const updateAgentSchema = z
  .object({
    email: z.string().trim().email().max(320).optional(),
    password: passwordSchema.optional(),
  })
  .strict()
  .refine((input) => input.email !== undefined || input.password !== undefined, {
    message: "Email or password is required",
  });

export type UpdateAgentInput = z.infer<typeof updateAgentSchema>;
