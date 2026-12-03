import assert from "node:assert/strict";
import { test } from "node:test";
import type { DatabaseService } from "../src/database/database.service.js";
import { TenantWebsiteRepository } from "../src/modules/tenant-websites/tenant-website.repository.js";
import {
  createTenantWebsiteSchema,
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
  await repository.listPublicProperties("agent-a", 0, 20);
  assert.deepEqual(propertyWhere, {
    agentId: "agent-a",
    publishStatus: "PUBLISHED",
    status: { not: "ARCHIVED" },
  });
  assert.equal(publicTenantWebsiteQuerySchema.safeParse({ domain: "example.com", subdomain: "other" }).success, false);
});
