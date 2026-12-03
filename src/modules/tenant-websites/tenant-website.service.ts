import { randomBytes } from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import { Injectable } from "@nestjs/common";
import {
  AppError,
  ConflictError,
  NotFoundError,
} from "../../common/errors/app-error.js";
import { paginate } from "../../common/pagination/pagination.js";
import { toPagination } from "../../common/pagination/pagination.schema.js";
import { Prisma } from "../../database/prisma-client.js";
import { TenantWebsiteRepository } from "./tenant-website.repository.js";
import type {
  PublicTenantPropertiesQuery,
  PublicTenantWebsiteQuery,
  TenantWebsiteInput,
} from "./tenant-website.schema.js";

function websiteData(input: TenantWebsiteInput) {
  return {
    ...(input.domain !== undefined ? { domain: input.domain } : {}),
    ...(input.subdomain !== undefined ? { subdomain: input.subdomain } : {}),
    ...(input.isEnabled !== undefined ? { isEnabled: input.isEnabled } : {}),
    ...(input.siteName !== undefined ? { siteName: input.siteName } : {}),
    ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl } : {}),
    ...(input.primaryColor !== undefined
      ? { primaryColor: input.primaryColor }
      : {}),
  };
}

@Injectable()
export class TenantWebsiteService {
  constructor(private readonly websites: TenantWebsiteRepository) {}

  private presentOwn(
    website: NonNullable<
      Awaited<ReturnType<TenantWebsiteRepository["findOwn"]>>
    >,
  ) {
    const { domainVerificationToken, ...safeWebsite } = website;
    return {
      ...safeWebsite,
      // The owner needs the token only while proving control of a new domain.
      domainVerificationRecord:
        website.domain && !website.domainVerifiedAt
          ? {
              name: `_realestate-verify.${website.domain}`,
              type: "TXT",
              value: domainVerificationToken,
            }
          : null,
    };
  }

  async create(tenantId: string, input: TenantWebsiteInput) {
    try {
      const website = await this.websites.create(tenantId, {
        ...websiteData(input),
        domainVerificationToken: input.domain
          ? randomBytes(24).toString("hex")
          : null,
        domainVerifiedAt: null,
      });
      return this.presentOwn(website);
    } catch (error) {
      this.rethrowConflict(error);
    }
  }

  async getOwn(tenantId: string) {
    const website = await this.websites.findOwn(tenantId);
    if (!website) throw new NotFoundError("Website not found");
    return this.presentOwn(website);
  }

  async update(tenantId: string, input: TenantWebsiteInput) {
    const current = await this.websites.findOwn(tenantId);
    if (!current) throw new NotFoundError("Website not found");
    const domainChanged =
      input.domain !== undefined && input.domain !== current.domain;
    try {
      const result = await this.websites.updateOwn(tenantId, {
        ...websiteData(input),
        ...(domainChanged
          ? {
              domainVerificationToken: input.domain
                ? randomBytes(24).toString("hex")
                : null,
              domainVerifiedAt: null,
            }
          : {}),
      });
      if (result.count !== 1) throw new NotFoundError("Website not found");
      return this.getOwn(tenantId);
    } catch (error) {
      this.rethrowConflict(error);
    }
  }

  async verifyDomain(tenantId: string) {
    const website = await this.websites.findOwn(tenantId);
    if (!website) throw new NotFoundError("Website not found");
    if (!website.domain || !website.domainVerificationToken) {
      throw new AppError("VALIDATION_ERROR", "Set a custom domain first", 400);
    }
    let records: string[][];
    try {
      records = await resolveTxt(`_realestate-verify.${website.domain}`);
    } catch {
      throw new AppError(
        "VALIDATION_ERROR",
        "Domain verification TXT record not found",
        400,
      );
    }
    if (
      !records.some(
        (record) => record.join("") === website.domainVerificationToken,
      )
    ) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Domain verification TXT record does not match",
        400,
      );
    }
    const result = await this.websites.markDomainVerified(
      tenantId,
      website.domain,
      website.domainVerificationToken,
    );
    if (result.count !== 1)
      throw new ConflictError("Domain changed during verification");
    return this.getOwn(tenantId);
  }

  async delete(tenantId: string): Promise<void> {
    const result = await this.websites.deleteOwn(tenantId);
    if (result.count !== 1) throw new NotFoundError("Website not found");
  }

  async getPublic(input: PublicTenantWebsiteQuery) {
    const website = await this.websites.findPublic(input);
    if (!website) throw new NotFoundError("Website not found");
    const { tenantId: _tenantId, ...publicWebsite } = website;
    return publicWebsite;
  }

  async listPublicProperties(input: PublicTenantPropertiesQuery) {
    const website = await this.websites.findPublic(input);
    if (!website) throw new NotFoundError("Website not found");
    const { skip, take, page, pageSize } = toPagination(input);
    const [items, total] = await this.websites.listPublicProperties(
      website.tenantId,
      skip,
      take,
    );
    return paginate(
      items.map((property) => ({
        ...property,
        priceNpr: property.priceNpr?.toString() ?? null,
        builtUpAreaSqMm: property.builtUpAreaSqMm?.toString() ?? null,
        roadAccessMeters: property.roadAccessMeters?.toString() ?? null,
      })),
      page,
      pageSize,
      total,
    );
  }

  private rethrowConflict(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new ConflictError(
        "Website, domain, or subdomain is already in use",
      );
    }
    throw error;
  }
}
