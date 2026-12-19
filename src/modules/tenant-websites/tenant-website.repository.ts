import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../database/database.service.js";
import type { Prisma } from "../../database/prisma-client.js";
import { uuidSchema } from "../../common/pipes/uuid.schema.js";
import {
  propertySearchOrderBy,
  propertySearchWhere,
} from "../properties/property-search.js";
import type {
  PublicTenantPropertiesQuery,
  PublicTenantWebsiteQuery,
} from "./tenant-website.schema.js";

const publicPropertySelect = {
  id: true,
  slug: true,
  code: true,
  title: true,
  propertyType: true,
  transactionType: true,
  status: true,
  province: true,
  district: true,
  municipality: true,
  locality: true,
  priceNpr: true,
  landAreaValue: true,
  landAreaUnit: true,
  landAreaSqMm: true,
  builtUpAreaSqMm: true,
  bedrooms: true,
  bathrooms: true,
  roadAccessMeters: true,
  facing: true,
  description: true,
  createdAt: true,
  images: {
    orderBy: { position: "asc" as const },
    select: { objectKey: true, position: true, isCover: true },
  },
} satisfies Prisma.PropertySelect;

@Injectable()
export class TenantWebsiteRepository {
  constructor(private readonly db: DatabaseService) {}

  create(
    tenantId: string,
    data: Omit<Prisma.TenantWebsiteUncheckedCreateInput, "tenantId">,
  ) {
    return this.db.tenantWebsite.create({ data: { ...data, tenantId } });
  }

  findOwn(tenantId: string) {
    return this.db.tenantWebsite.findUnique({ where: { tenantId } });
  }

  updateOwn(
    tenantId: string,
    data: Prisma.TenantWebsiteUpdateManyMutationInput,
  ) {
    return this.db.tenantWebsite.updateMany({ where: { tenantId }, data });
  }

  markDomainVerified(tenantId: string, domain: string, token: string) {
    return this.db.tenantWebsite.updateMany({
      where: { tenantId, domain, domainVerificationToken: token },
      data: { domainVerifiedAt: new Date() },
    });
  }

  deleteOwn(tenantId: string) {
    return this.db.tenantWebsite.deleteMany({ where: { tenantId } });
  }

  findPublic(input: PublicTenantWebsiteQuery) {
    return this.db.tenantWebsite.findFirst({
      where: {
        isEnabled: true,
        tenant: { role: "AGENT", status: "ACTIVE" },
        ...(input.domain
          ? { domain: input.domain, domainVerifiedAt: { not: null } }
          : { subdomain: input.subdomain! }),
      },
      select: {
        tenantId: true,
        domain: true,
        subdomain: true,
        siteName: true,
        logoUrl: true,
        primaryColor: true,
        facebookUrl: true,
        tiktokUrl: true,
        instagramUrl: true,
        youtubeUrl: true,
        xUrl: true,
        whatsappUrl: true,
        footerText: true,
        phoneNumbers: true,
      },
    });
  }

  listPublicProperties(
    tenantId: string,
    input: PublicTenantPropertiesQuery,
    skip: number,
    take: number,
  ) {
    const where: Prisma.PropertyWhereInput = {
      ...propertySearchWhere(input),
      agentId: tenantId,
      publishStatus: "PUBLISHED",
      status: input.status ?? { not: "ARCHIVED" },
    };
    return Promise.all([
      this.db.property.findMany({
        where,
        select: publicPropertySelect,
        orderBy: propertySearchOrderBy(input),
        skip,
        take,
      }),
      this.db.property.count({ where }),
    ]);
  }

  getPublicProperty(tenantId: string, identifier: string) {
    return this.db.property.findFirst({
      where: {
        ...(uuidSchema.safeParse(identifier).success
          ? { id: identifier }
          : { slug: identifier }),
        agentId: tenantId,
        publishStatus: "PUBLISHED",
        status: { not: "ARCHIVED" },
      },
      select: publicPropertySelect,
    });
  }
}
