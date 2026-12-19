import assert from "node:assert/strict";
import { test } from "node:test";
import type { DatabaseService } from "../src/database/database.service.js";
import type { ConfigService } from "@nestjs/config";
import type { Environment } from "../src/config/environment.js";
import { TenantWebsiteRepository } from "../src/modules/tenant-websites/tenant-website.repository.js";
import { TenantWebsiteService } from "../src/modules/tenant-websites/tenant-website.service.js";
import {
  createTenantWebsiteSchema,
  publicTenantPropertiesQuerySchema,
  publicTenantWebsiteQuerySchema,
  updateTenantWebsiteSchema,
} from "../src/modules/tenant-websites/tenant-website.schema.js";

test("website writes always use the authenticated tenant id", async () => {
  const calls: Array<{ operation: string; where?: Record<string, unknown>; data?: Record<string, unknown> }> = [];
  const tenantWebsite = {
    create: async (args: { data: Record<string, unknown> }) => { calls.push({ operation: "create", data: args.data }); return args.data; },
    findUnique: async (args: { where: Record<string, unknown> }) => { calls.push({ operation: "find", where: args.where }); return null; },
    updateMany: async (args: { where: Record<string, unknown>; data: Record<string, unknown> }) => { calls.push({ operation: "update", where: args.where, data: args.data }); return { count: 1 }; },
    deleteMany: async (args: { where: Record<string, unknown> }) => { calls.push({ operation: "delete", where: args.where }); return { count: 1 }; },
  };
  const repository = new TenantWebsiteRepository({ tenantWebsite } as unknown as DatabaseService);
  await repository.create("agent-a", { domain: "a.example.com" });
  await repository.findOwn("agent-a");
  await repository.updateOwn("agent-a", { siteName: "A" });
  await repository.deleteOwn("agent-a");
  assert.equal(calls[0]?.data?.tenantId, "agent-a");
  assert.ok(calls.slice(1).every((call) => call.where?.tenantId === "agent-a"));
  assert.equal(createTenantWebsiteSchema.safeParse({ tenantId: "agent-b" }).success, false);
  assert.equal(updateTenantWebsiteSchema.safeParse({ tenantId: "agent-b", domain: "b.example.com" }).success, false);
});

test("social links are optional, saved independently, and can be cleared", async () => {
  const links = {
    facebookUrl: "https://www.facebook.com/agency",
    tiktokUrl: "https://www.tiktok.com/@agency",
    instagramUrl: "https://www.instagram.com/agency",
    youtubeUrl: "https://www.youtube.com/@agency",
    xUrl: "https://x.com/agency",
    whatsappUrl: "https://wa.me/9779800000000",
  };
  assert.equal(createTenantWebsiteSchema.safeParse({}).success, true);
  assert.equal(createTenantWebsiteSchema.safeParse(links).success, true);
  assert.equal(updateTenantWebsiteSchema.safeParse({ xUrl: null }).success, true);
  assert.equal(updateTenantWebsiteSchema.safeParse({ facebookUrl: "http://facebook.com/agency" }).success, false);

  let saved: Record<string, unknown> | null = null;
  const repository = {
    create: async (_tenantId: string, data: Record<string, unknown>) => {
      saved = { ...data };
      return saved;
    },
    findOwn: async () => saved,
    updateOwn: async (_tenantId: string, data: Record<string, unknown>) => {
      saved = { ...saved, ...data };
      return { count: 1 };
    },
  } as unknown as TenantWebsiteRepository;
  const service = new TenantWebsiteService(repository, {} as ConfigService<Environment, true>);
  const created = await service.create("agent-a", createTenantWebsiteSchema.parse(links));
  for (const [key, value] of Object.entries(links)) {
    assert.equal(created[key as keyof typeof created], value);
  }
  const updated = await service.update("agent-a", updateTenantWebsiteSchema.parse({ xUrl: null }));
  assert.equal(updated.xUrl, null);
  assert.equal(updated.facebookUrl, links.facebookUrl);
});

test("footer text and up to three phone numbers can be saved and cleared", async () => {
  const input = {
    footerText: "Find your next home with us",
    phoneNumbers: ["+977 9800000000", "01-5551234", "9800000001"],
  };
  assert.equal(createTenantWebsiteSchema.safeParse(input).success, true);
  assert.equal(createTenantWebsiteSchema.safeParse({ phoneNumbers: [...input.phoneNumbers, "9800000002"] }).success, false);
  assert.equal(createTenantWebsiteSchema.safeParse({ phoneNumbers: [" "] }).success, false);

  let saved: Record<string, unknown> = {};
  const repository = {
    create: async (_tenantId: string, data: Record<string, unknown>) => {
      saved = { ...data };
      return saved;
    },
    findOwn: async () => saved,
    updateOwn: async (_tenantId: string, data: Record<string, unknown>) => {
      saved = { ...saved, ...data };
      return { count: 1 };
    },
  } as unknown as TenantWebsiteRepository;
  const service = new TenantWebsiteService(repository, {} as ConfigService<Environment, true>);
  const created = await service.create("agent-a", createTenantWebsiteSchema.parse(input));
  assert.equal(created.footerText, input.footerText);
  assert.deepEqual(created.phoneNumbers, input.phoneNumbers);
  const updated = await service.update("agent-a", updateTenantWebsiteSchema.parse({ footerText: null, phoneNumbers: [] }));
  assert.equal(updated.footerText, null);
  assert.deepEqual(updated.phoneNumbers, []);
});

test("public lookup requires a verified custom domain and published properties", async () => {
  let lookupWhere: Record<string, unknown> | undefined;
  let lookupSelect: Record<string, unknown> | undefined;
  let propertyWhere: Record<string, unknown> | undefined;
  const repository = new TenantWebsiteRepository({
    tenantWebsite: {
      findFirst: async ({ where, select }: { where: Record<string, unknown>; select: Record<string, unknown> }) => { lookupWhere = where; lookupSelect = select; return null; },
    },
    property: {
      findMany: async ({ where }: { where: Record<string, unknown> }) => { propertyWhere = where; return []; },
      count: async () => 0,
    },
  } as unknown as DatabaseService);
  await repository.findPublic(publicTenantWebsiteQuerySchema.parse({ domain: "Example.COM" }));
  assert.equal(lookupWhere?.domain, "example.com");
  assert.deepEqual(lookupWhere?.domainVerifiedAt, { not: null });
  assert.equal(lookupWhere?.isEnabled, true);
  for (const field of ["facebookUrl", "tiktokUrl", "instagramUrl", "youtubeUrl", "xUrl", "whatsappUrl"]) {
    assert.equal(lookupSelect?.[field], true);
  }
  assert.equal(lookupSelect?.footerText, true);
  assert.equal(lookupSelect?.phoneNumbers, true);
  await repository.listPublicProperties("agent-a", publicTenantPropertiesQuerySchema.parse({ subdomain: "agent-a" }), 0, 20);
  assert.deepEqual(propertyWhere, {
    agentId: "agent-a",
    publishStatus: "PUBLISHED",
    status: { not: "ARCHIVED" },
  });
  assert.equal(publicTenantWebsiteQuerySchema.safeParse({ domain: "example.com", subdomain: "other" }).success, false);
});

test("public property filters preserve visibility and paginate filtered results", async () => {
  let findArgs: Record<string, unknown> | undefined;
  let countWhere: Record<string, unknown> | undefined;
  const repository = new TenantWebsiteRepository({
    property: {
      findMany: async (args: Record<string, unknown>) => { findArgs = args; return []; },
      count: async ({ where }: { where: Record<string, unknown> }) => { countWhere = where; return 0; },
    },
  } as unknown as DatabaseService);
  const input = publicTenantPropertiesQuerySchema.parse({
    subdomain: "agent-a", search: "garden", location: "Lalitpur",
    propertyType: "HOUSE", transactionType: "SALE", status: "ACTIVE",
    minPriceNpr: "100000", maxPriceNpr: "500000",
    minLandAreaSqM: "10", maxLandAreaSqM: "20",
    minBedrooms: "2", minRoadAccessMeters: "3", sort: "price_asc",
  });
  await repository.listPublicProperties("agent-a", input, 20, 10);
  const where = findArgs?.where as Record<string, unknown>;
  assert.deepEqual(countWhere, where);
  assert.equal(where.agentId, "agent-a");
  assert.equal(where.publishStatus, "PUBLISHED");
  assert.equal(where.status, "ACTIVE");
  assert.equal(where.propertyType, "HOUSE");
  assert.equal(where.transactionType, "SALE");
  assert.deepEqual(where.priceNpr, { gte: 100000n, lte: 500000n });
  assert.deepEqual(where.bedrooms, { gte: 2 });
  assert.ok(where.landAreaSqMm);
  assert.ok(where.roadAccessMeters);
  assert.ok(where.OR);
  assert.ok(where.AND);
  assert.deepEqual(findArgs?.orderBy, [{ priceNpr: "asc" }, { id: "asc" }]);
  assert.equal(findArgs?.skip, 20);
  assert.equal(findArgs?.take, 10);
  for (const forbidden of [{ status: "ARCHIVED" }, { publishStatus: "UNPUBLISHED" }, { ownerClientId: "00000000-0000-4000-8000-000000000001" }]) {
    assert.equal(publicTenantPropertiesQuerySchema.safeParse({ subdomain: "agent-a", ...forbidden }).success, false);
  }
  assert.equal(publicTenantPropertiesQuerySchema.safeParse({ subdomain: "agent-a", minPriceNpr: "5", maxPriceNpr: "4" }).success, false);
});

test("public property detail is scoped to published properties of the selected agent", async () => {
  let where: Record<string, unknown> | undefined;
  let select: Record<string, unknown> | undefined;
  const repository = new TenantWebsiteRepository({
    property: {
      findFirst: async (args: { where: Record<string, unknown>; select: Record<string, unknown> }) => {
        where = args.where;
        select = args.select;
        return null;
      },
    },
  } as unknown as DatabaseService);
  await repository.getPublicProperty("agent-a", "00000000-0000-4000-8000-000000000001");
  assert.deepEqual(where, {
    id: "00000000-0000-4000-8000-000000000001",
    agentId: "agent-a",
    publishStatus: "PUBLISHED",
    status: { not: "ARCHIVED" },
  });
  await repository.getPublicProperty("agent-a", "two-bedroom-house-00000000-0000-4000-8000-000000000001");
  assert.deepEqual(where, {
    slug: "two-bedroom-house-00000000-0000-4000-8000-000000000001",
    agentId: "agent-a",
    publishStatus: "PUBLISHED",
    status: { not: "ARCHIVED" },
  });
  assert.equal(select?.slug, true);
});

test("public property detail returns only the selected website's published image URLs", async () => {
  const repository = {
    findPublic: async () => ({ tenantId: "agent-a" }),
    getPublicProperty: async (agent: string, id: string) => {
      assert.equal(agent, "agent-a");
      assert.equal(id, "00000000-0000-4000-8000-000000000001");
      return {
        id,
        priceNpr: 5000000n,
        landAreaSqMm: 1000000n,
        builtUpAreaSqMm: null,
        roadAccessMeters: null,
        images: [{ objectKey: "/properties/agent-a/photo 1.jpg", position: 1, isCover: true }],
      };
    },
  } as unknown as TenantWebsiteRepository;
  const config = { get: () => "https://ik.imagekit.io/example/" } as unknown as ConfigService<Environment, true>;
  const service = new TenantWebsiteService(repository, config);
  const result = await service.getPublicProperty(
    publicTenantWebsiteQuerySchema.parse({ subdomain: "test" }),
    "00000000-0000-4000-8000-000000000001",
  );
  assert.equal(result.priceNpr, "5000000");
  assert.deepEqual(result.images, [{
    url: "https://ik.imagekit.io/example/properties/agent-a/photo%201.jpg",
    position: 1,
    isCover: true,
  }]);
});
