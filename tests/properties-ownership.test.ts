import assert from "node:assert/strict";
import { test } from "node:test";
import { PropertiesRepository } from "../src/modules/properties/properties.repository.js";
import { PropertiesService } from "../src/modules/properties/properties.service.js";
import { createPropertySchema, listArchivedPropertiesSchema, listPropertiesSchema, updatePropertySchema } from "../src/modules/properties/properties.schema.js";
import type { DatabaseService } from "../src/database/database.service.js";
import type { ClientsService } from "../src/modules/clients/clients.service.js";
import { propertySlug } from "../src/modules/properties/property-slug.js";

test("property repository scopes reads, lists, and mutations to agent", async () => {
  const calls: Array<{ operation: string; where: { agentId: string; id?: string; status?: unknown } }> = [];
  const property = {
    findFirst: async ({ where }: { where: { agentId: string; id: string } }) => {
      calls.push({ operation: "findFirst", where });
      return null;
    },
    updateMany: async ({ where }: { where: { agentId: string; id: string } }) => {
      calls.push({ operation: "updateMany", where });
      return { count: 0 };
    },
    findMany: async ({ where }: { where: { agentId: string } }) => {
      calls.push({ operation: "findMany", where });
      return [];
    },
    count: async ({ where }: { where: { agentId: string } }) => {
      calls.push({ operation: "count", where });
      return 0;
    },
  };
  const repository = new PropertiesRepository({ property } as unknown as DatabaseService);
  await repository.findOne("agent-a", "property-b");
  await repository.update("agent-a", "property-b", { title: "Changed" });
  await repository.list("agent-a", listPropertiesSchema.parse({ location: "Lalitpur" }), 0, 20);
  assert.deepEqual(calls.map((call) => call.operation), ["findFirst", "updateMany", "findMany", "count"]);
  assert.ok(calls.every((call) => call.where.agentId === "agent-a"));
  assert.equal(calls[0]?.where.id, "property-b");
  assert.equal(calls[1]?.where.id, "property-b");
  assert.deepEqual(calls[2]?.where.status, { not: "ARCHIVED" });
  assert.deepEqual(calls[3]?.where.status, { not: "ARCHIVED" });
});

test("property creation rejects supplied agent and foreign owner", async () => {
  assert.equal(createPropertySchema.safeParse({ title: "House", propertyType: "HOUSE", transactionType: "SALE", agentId: "agent-b" }).success, false);
  assert.equal(createPropertySchema.safeParse({ title: "House", propertyType: "HOUSE", transactionType: "SALE", clientName: "Owner" }).success, false);
  let created = false;
  const repository = { create: async () => { created = true; } } as unknown as PropertiesRepository;
  const clients = { get: async () => { throw Object.assign(new Error("Client not found"), { statusCode: 404 }); } } as unknown as ClientsService;
  const service = new PropertiesService(repository, clients);
  const input = createPropertySchema.parse({ code: "p1", title: "House", propertyType: "HOUSE", transactionType: "SALE", ownerClientId: "00000000-0000-4000-8000-000000000001", latitude: 27.7, longitude: 85.3 });
  await assert.rejects(service.create("agent-a", input), { statusCode: 404 });
  assert.equal(created, false);
});

test("property creation assigns a slug from the title and required code", async () => {
  let created: Record<string, unknown> | undefined;
  const repository = {
    create: async (data: Record<string, unknown>) => {
      created = data;
      return data;
    },
  } as unknown as PropertiesRepository;
  const service = new PropertiesService(repository, {} as ClientsService);
  const input = createPropertySchema.parse({
    title: "Two Bedroom House, Lalitpur!",
    code: "p42",
    propertyType: "HOUSE",
    transactionType: "SALE",
    clientName: "Owner",
  });
  const result = await service.create("agent-a", input);
  assert.equal(created?.slug, "two-bedroom-house-lalitpur-p42");
  assert.equal(result.slug, created?.slug);
  assert.equal(propertySlug("घर", "p42"), "property-p42");
  assert.equal(propertySlug("House", "!"), "house-21");
});

test("property client name persists on create and update and is returned by get", async () => {
  const stored: { clientName: string | null } = { clientName: null };
  const repository = {
    create: async (data: { clientName: string | null }) => {
      stored.clientName = data.clientName;
      return { ...stored };
    },
    update: async (_agentId: string, _id: string, data: { clientName?: string | null }) => {
      if (data.clientName !== undefined) stored.clientName = data.clientName;
      return { count: 1 };
    },
    findOne: async () => ({ ...stored }),
  } as unknown as PropertiesRepository;
  const service = new PropertiesService(repository, {} as ClientsService);

  const created = await service.create("agent-a", createPropertySchema.parse({
    code: "p2",
    title: "House",
    propertyType: "HOUSE",
    transactionType: "SALE",
    clientName: "First Client",
  }));
  assert.equal(created.clientName, "First Client");

  const updated = await service.update("agent-a", "property-a", updatePropertySchema.parse({ clientName: "New Client" }));
  assert.equal(updated.clientName, "New Client");
  assert.equal((await service.get("agent-a", "property-a")).clientName, "New Client");

  await service.update("agent-a", "property-a", updatePropertySchema.parse({ clientName: null }));
  assert.equal((await service.get("agent-a", "property-a")).clientName, null);
});

test("changing a property code updates its slug; changing only the title does not", async () => {
  const updates: Record<string, unknown>[] = [];
  const repository = {
    findOne: async () => ({ title: "Old House", code: "p10" }),
    update: async (_agentId: string, _id: string, data: Record<string, unknown>) => {
      updates.push(data);
      return { count: 1 };
    },
  } as unknown as PropertiesRepository;
  const service = new PropertiesService(repository, {} as ClientsService);
  await service.update("agent-a", "property-a", updatePropertySchema.parse({ title: "New House" }));
  assert.equal(updates[0]?.slug, undefined);
  await service.update("agent-a", "property-a", updatePropertySchema.parse({ code: "p11", title: "New House" }));
  assert.equal(updates[1]?.slug, "new-house-p11");
  assert.equal(updatePropertySchema.safeParse({ code: null }).success, false);
});

test("property updates accept flat land area fields and keep the stored area in sync", async () => {
  const updates: Record<string, unknown>[] = [];
  const repository = {
    update: async (_agentId: string, _id: string, data: Record<string, unknown>) => {
      updates.push(data);
      return { count: 1 };
    },
    findOne: async () => ({}),
  } as unknown as PropertiesRepository;
  const service = new PropertiesService(repository, {} as ClientsService);

  await service.update("agent-a", "property-a", updatePropertySchema.parse({ landAreaValue: "2", landAreaUnit: "AANA" }));
  assert.equal(updates[0]?.landAreaValue, "2");
  assert.equal(updates[0]?.landAreaUnit, "AANA");
  assert.equal(updates[0]?.landAreaSqMm, 63_592_131n);

  await service.update("agent-a", "property-a", updatePropertySchema.parse({ landAreaValue: null, landAreaUnit: null }));
  assert.equal(updates[1]?.landAreaSqMm, null);
  assert.equal(updates[1]?.landAreaValue, null);
  assert.equal(updates[1]?.landAreaUnit, null);

  assert.equal(updatePropertySchema.safeParse({ landAreaValue: "2" }).success, false);
  assert.equal(updatePropertySchema.safeParse({ landAreaValue: "2", landAreaUnit: null }).success, false);
  assert.equal(updatePropertySchema.safeParse({ landArea: { value: "2", unit: "AANA" } }).success, true);
});

test("archived property list keeps search and pagination while forcing archived status", async () => {
  let received: { agentId: string; status?: string; search?: string; skip: number; take: number } | undefined;
  const repository = {
    list: async (agentId: string, input: { status?: string; search?: string }, skip: number, take: number) => {
      received = { agentId, status: input.status, search: input.search, skip, take };
      return [[], 7] as const;
    },
  } as unknown as PropertiesRepository;
  const service = new PropertiesService(repository, {} as ClientsService);
  const input = listArchivedPropertiesSchema.parse({ page: "2", pageSize: "3", search: "house" });
  const result = await service.listArchived("agent-a", input);
  assert.deepEqual(received, { agentId: "agent-a", status: "ARCHIVED", search: "house", skip: 3, take: 3 });
  assert.deepEqual(result.pagination, { page: 2, pageSize: 3, total: 7, totalPages: 3 });
  assert.equal(listArchivedPropertiesSchema.safeParse({ status: "ACTIVE" }).success, false);
});

test("next property code follows the highest existing numeric p code", async () => {
  let highest: string | null = null;
  const repository = {
    highestNumericCode: async () => highest,
  } as unknown as PropertiesRepository;
  const service = new PropertiesService(repository, {} as ClientsService);

  assert.deepEqual(await service.nextCode(), { code: "p1" });
  highest = "10";
  assert.deepEqual(await service.nextCode(), { code: "p11" });
  highest = "9".repeat(49);
  await assert.rejects(service.nextCode(), { statusCode: 400 });
});
