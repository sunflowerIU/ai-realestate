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

test("public lookup requires a verified custom domain and published properties", async () => {
  let lookupWhere: Record<string, unknown> | undefined;
  let propertyWhere: Record<string, unknown> | undefined;
  const repository = new TenantWebsiteRepository({
    tenantWebsite: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => { lookupWhere = where; return null; },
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
  const repository = new TenantWebsiteRepository({
    property: {
      findFirst: async (args: { where: Record<string, unknown> }) => {
        where = args.where;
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
