import { z } from "zod";
import { paginationQuerySchema } from "../../common/pagination/pagination.schema.js";
import { publicTenantWebsiteQuerySchema } from "../tenant-websites/tenant-website.schema.js";

export const createInquirySchema = publicTenantWebsiteQuerySchema.safeExtend({
  name: z.string().trim().min(1).max(150),
  message: z.string().trim().min(1).max(5000),
  email: z.union([z.email().max(320), z.literal("")]).optional(),
  phone: z.string().trim().max(40).optional(),
}).refine((value) => Boolean(value.email || value.phone), {
  message: "Provide an email address or phone number",
  path: ["email"],
});

export const listInquiriesSchema = paginationQuerySchema.extend({
  viewed: z.enum(["all", "unread", "viewed"]).default("all"),
}).strict();

export type CreateInquiryInput = z.infer<typeof createInquirySchema>;
export type ListInquiriesInput = z.infer<typeof listInquiriesSchema>;
