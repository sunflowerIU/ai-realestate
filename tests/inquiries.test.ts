import assert from "node:assert/strict";
import { test } from "node:test";
import type { DatabaseService } from "../src/database/database.service.js";
import { InquiriesRepository } from "../src/modules/inquiries/inquiries.repository.js";
import { InquiriesService } from "../src/modules/inquiries/inquiries.service.js";
import { createInquirySchema, listInquiriesSchema } from "../src/modules/inquiries/inquiries.schema.js";
import type { TenantWebsiteRepository } from "../src/modules/tenant-websites/tenant-website.repository.js";

test("inquiry submission requires name, message, and email or phone", () => {
  const base = { subdomain: "example", name: "Amit", message: "Please call me" };
  assert.equal(createInquirySchema.safeParse(base).success, false);
  assert.equal(createInquirySchema.safeParse({ ...base, email: "a@example.com" }).success, true);
  assert.equal(createInquirySchema.safeParse({ ...base, phone: "9800000000" }).success, true);
  assert.equal(createInquirySchema.safeParse({ ...base, email: "invalid" }).success, false);
  assert.equal(createInquirySchema.safeParse({ ...base, phone: "   " }).success, false);
  assert.equal(createInquirySchema.safeParse({ ...base, phone: "9800000000", agentId: "other" }).success, false);
});

test("submission uses the agent of the resolved public website", async () => {
  let createdAgent = "";
  const inquiries = { create: async (agentId: string) => { createdAgent = agentId; return { id: "inquiry-1", createdAt: new Date() }; } } as unknown as InquiriesRepository;
  const websites = { findPublic: async () => ({ tenantId: "agent-a" }) } as unknown as TenantWebsiteRepository;
  const service = new InquiriesService(inquiries, websites);
  await service.create(createInquirySchema.parse({ subdomain: "example", name: "Amit", message: "Hello", phone: "9800000000" }));
  assert.equal(createdAgent, "agent-a");
});

test("inquiry reads and viewed updates are scoped to the signed-in agent", async () => {
  const calls: Array<{ action: string; where: Record<string, unknown> }> = [];
  const db = { inquiry: {
    findMany: async ({ where }: { where: Record<string, unknown> }) => { calls.push({ action: "list", where }); return []; },
    count: async ({ where }: { where: Record<string, unknown> }) => { calls.push({ action: "count", where }); return 0; },
    findFirst: async ({ where }: { where: Record<string, unknown> }) => { calls.push({ action: "get", where }); return null; },
    updateMany: async ({ where }: { where: Record<string, unknown> }) => { calls.push({ action: "view", where }); return { count: 0 }; },
  } } as unknown as DatabaseService;
  const repository = new InquiriesRepository(db);
  await repository.list("agent-a", listInquiriesSchema.parse({ viewed: "unread" }), 0, 20);
  await repository.findOne("agent-a", "inquiry-1");
  await repository.markViewed("agent-a", "inquiry-1");
  assert.ok(calls.every(({ where }) => where.agentId === "agent-a"));
  assert.deepEqual(calls.find(({ action }) => action === "view")?.where, { agentId: "agent-a", id: "inquiry-1", viewedAt: null });
});
