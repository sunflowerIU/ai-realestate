import { z } from "zod";

export const confirmImageSchema = z.object({
  fileId: z.string().trim().min(1).max(128),
}).strict();

export type ConfirmImageInput = z.infer<typeof confirmImageSchema>;
