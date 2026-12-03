import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../database/database.service.js";
import type { Prisma } from "../../database/prisma-client.js";
import type { PublicTenantWebsiteQuery } from "./tenant-website.schema.js";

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
      },
    });
  }

  listPublicProperties(tenantId: string, skip: number, take: number) {
    const where: Prisma.PropertyWhereInput = {
      agentId: tenantId,
      publishStatus: "PUBLISHED",
      status: { not: "ARCHIVED" },
    };
    return Promise.all([
      this.db.property.findMany({
        where,
        select: {
          id: true,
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
          builtUpAreaSqMm: true,
          bedrooms: true,
          bathrooms: true,
          roadAccessMeters: true,
          facing: true,
          description: true,
          latitude: false,
          longitude: false,
          createdAt: true,
        },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip,
        take,
      }),
      this.db.property.count({ where }),
    ]);
  }
}
