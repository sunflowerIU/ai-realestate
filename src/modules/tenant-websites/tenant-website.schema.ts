import { z } from "zod";
import { propertySearchQuerySchema } from "../properties/properties.schema.js";

const domain = z
  .string()
  .trim()
  .toLowerCase()
  .max(253)
  .refine(
    (value) =>
      /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(
        value,
      ),
    "Enter a domain name without a protocol, path, or port",
  );
const subdomain = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/,
    "Enter a valid subdomain label",
  )
  .refine(
    (value) => !["admin", "api", "www"].includes(value),
    "This subdomain is reserved",
  );
const socialUrl = z
  .url()
  .max(2048)
  .refine((value) => value.startsWith("https://"), "Use an HTTPS URL")
  .nullable()
  .optional();
const websiteFields = z
  .object({
    domain: domain.nullable().optional(),
    subdomain: subdomain.nullable().optional(),
    isEnabled: z.boolean().optional(),
    siteName: z.string().trim().min(1).max(120).nullable().optional(),
    logoUrl: z
      .url()
      .max(2048)
      .refine((value) => value.startsWith("https://"), "Use an HTTPS logo URL")
      .nullable()
      .optional(),
    primaryColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .nullable()
      .optional(),
    facebookUrl: socialUrl,
    tiktokUrl: socialUrl,
    instagramUrl: socialUrl,
    youtubeUrl: socialUrl,
    xUrl: socialUrl,
    whatsappUrl: socialUrl,
    footerText: z.string().trim().min(1).max(1000).nullable().optional(),
    phoneNumbers: z.array(z.string().trim().min(1).max(40)).max(3).optional(),
  })
  .strict();

export const createTenantWebsiteSchema = websiteFields;
export const updateTenantWebsiteSchema = websiteFields.refine(
  (input) => Object.keys(input).length > 0,
  "At least one field is required",
);

const publicLookup = z
  .object({
    domain: domain.optional(),
    subdomain: subdomain.optional(),
  })
  .strict()
  .refine(
    (input) =>
      Number(input.domain !== undefined) +
        Number(input.subdomain !== undefined) ===
      1,
    "Provide either domain or subdomain",
  );

export const publicTenantWebsiteQuerySchema = publicLookup;
export const publicTenantPropertiesQuerySchema = propertySearchQuerySchema
  .safeExtend({
    ...publicLookup.shape,
    status: propertySearchQuerySchema.shape.status
      .unwrap()
      .exclude(["ARCHIVED"])
      .optional(),
  })
  .strict()
  .refine(
    (input) =>
      Number(input.domain !== undefined) +
        Number(input.subdomain !== undefined) ===
      1,
    "Provide either domain or subdomain",
  );

export type TenantWebsiteInput = z.infer<typeof websiteFields>;
export type PublicTenantWebsiteQuery = z.infer<
  typeof publicTenantWebsiteQuerySchema
>;
export type PublicTenantPropertiesQuery = z.infer<
  typeof publicTenantPropertiesQuerySchema
>;
