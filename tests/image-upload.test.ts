import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import type { ConfigService } from "@nestjs/config";
import type { Environment } from "../src/config/environment.js";
import type { DatabaseService } from "../src/database/database.service.js";
import { ImageUploadRepository } from "../src/modules/image-upload/image-upload.repository.js";
import { ImageUploadService } from "../src/modules/image-upload/image-upload.service.js";

const agentId = "11111111-1111-4111-8111-111111111111";
const propertyId = "22222222-2222-4222-8222-222222222222";
const property = { id: propertyId, code: "p61" };
const folder = `/properties/${agentId}/p61`;
const config = {
  get: (key: string) => ({
    IMAGEKIT_PRIVATE_KEY: "private_test_key",
    IMAGEKIT_PUBLIC_KEY: "public_test_key",
    IMAGEKIT_URL_ENDPOINT: "https://ik.imagekit.io/example",
  })[key as "IMAGEKIT_PRIVATE_KEY" | "IMAGEKIT_PUBLIC_KEY" | "IMAGEKIT_URL_ENDPOINT"],
} as ConfigService<Environment, true>;

test("upload auth requires an owned property and signs a short lived token", async () => {
  const repository = {
    findProperty: async (agent: string, id: string) => agent === agentId && id === propertyId ? property : null,
  } as ImageUploadRepository;
  const service = new ImageUploadService(repository, config);

  await assert.rejects(service.createUploadAuth("another-agent", propertyId), { statusCode: 404 });
  const auth = await service.createUploadAuth(agentId, propertyId);
  assert.equal(auth.uploadUrl, "https://upload.imagekit.io/api/v1/files/upload");
  assert.equal(auth.folder, folder);
  assert.equal(auth.publicKey, "public_test_key");
  assert.equal(auth.signature, createHmac("sha1", "private_test_key").update(`${auth.token}${auth.expire}`).digest("hex"));
  assert.ok(auth.expire > Date.now() / 1000);
  assert.ok(auth.expire <= Date.now() / 1000 + 15 * 60);
  assert.equal("privateKey" in auth, false);
});

test("property images require a safe property code", async () => {
  let code: string | null = null;
  const repository = {
    findProperty: async () => ({ ...property, code }),
  } as ImageUploadRepository;
  const service = new ImageUploadService(repository, config);
  await assert.rejects(service.createUploadAuth(agentId, propertyId), { statusCode: 400 });
  code = "other/folder";
  await assert.rejects(service.createUploadAuth(agentId, propertyId), { statusCode: 400 });
});

test("confirmation verifies ImageKit file ownership and persists its actual metadata", async () => {
  const originalFetch = globalThis.fetch;
  const stored: Array<{ objectKey: string; contentType: string; size: bigint }> = [];
  const repository = {
    findProperty: async () => property,
    add: async (_agent: string, _property: string, objectKey: string, contentType: string, size: bigint) => {
      stored.push({ objectKey, contentType, size });
      return { kind: "created", image: { id: "image-1", objectKey, contentType, fileSizeBytes: size, position: 1, isCover: true } };
    },
  } as unknown as ImageUploadRepository;
  const service = new ImageUploadService(repository, config);
  let filePath = "/properties/other-agent/p61/foreign.jpg";
  globalThis.fetch = async (url, init) => {
    assert.equal(String(url), "https://api.imagekit.io/v1/files/file-1/details");
    assert.equal(init?.method, undefined);
    return new Response(JSON.stringify({
      fileId: "file-1", filePath, fileType: "image", mime: "image/jpeg", size: 1234,
    }), { status: 200 });
  };
  try {
    await assert.rejects(service.confirm(agentId, propertyId, "file-1"), { statusCode: 403 });
    assert.equal(stored.length, 0);
    filePath = `/properties/${agentId}/p62/foreign.jpg`;
    await assert.rejects(service.confirm(agentId, propertyId, "file-1"), { statusCode: 403 });
    assert.equal(stored.length, 0);
    filePath = `${folder}/front door.jpg`;
    const image = await service.confirm(agentId, propertyId, "file-1");
    assert.deepEqual(stored, [{ objectKey: filePath, contentType: "image/jpeg", size: 1234n }]);
    assert.equal(image.fileName, "front door.jpg");
    assert.equal(image.url, `https://ik.imagekit.io/example${folder}/front%20door.jpg`);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("repository scopes property lookup and makes the first attached image the cover", async () => {
  const values: unknown[] = [];
  const db = {
    $queryRaw: async (query: TemplateStringsArray, ...params: unknown[]) => {
      assert.match(query.join("?"), /FOR UPDATE/);
      values.push(...params);
      return [{ id: propertyId }];
    },
    propertyImage: {
      findMany: async () => [],
      create: async ({ data }: { data: Record<string, unknown> }) => ({ id: "image-1", ...data }),
    },
    transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback(db),
  } as unknown as DatabaseService;
  const repository = new ImageUploadRepository(db);
  const result = await repository.add(agentId, propertyId, `${folder}/front.jpg`, "image/jpeg", 10n);
  assert.deepEqual(values, [propertyId, agentId]);
  assert.equal(result.kind, "created");
  if (result.kind === "created") {
    assert.equal(result.image.position, 1);
    assert.equal(result.image.isCover, true);
  }
});

test("cover replacement updates the existing cover without using another image slot", async () => {
  const originalFetch = globalThis.fetch;
  let updated: Record<string, unknown> | undefined;
  const oldCover = { id: "image-1", propertyId, objectKey: `${folder}/old.jpg`, contentType: "image/jpeg", fileSizeBytes: 10n, position: 1, isCover: true };
  const db = {
    $queryRaw: async () => [{ id: propertyId }],
    property: { findFirst: async () => property },
    propertyImage: {
      findFirst: async () => oldCover,
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        assert.deepEqual(where, { id: oldCover.id });
        updated = data;
        return { ...oldCover, ...data };
      },
    },
    transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback(db),
  } as unknown as DatabaseService;
  const service = new ImageUploadService(new ImageUploadRepository(db), config);
  globalThis.fetch = async () => new Response(JSON.stringify({
    fileId: "new-file", filePath: `${folder}/new.jpg`, fileType: "image", mime: "image/jpeg", size: 1234,
  }), { status: 200 });
  try {
    const image = await service.replaceCover(agentId, propertyId, "new-file");
    assert.deepEqual(updated, { objectKey: `${folder}/new.jpg`, contentType: "image/jpeg", fileSizeBytes: 1234n });
    assert.equal(image.id, oldCover.id);
    assert.equal(image.position, 1);
    assert.equal(image.isCover, true);
    assert.equal(image.fileName, "new.jpg");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("logo upload auth requires a website and uses an agent-specific folder", async () => {
  const repository = {
    findWebsite: async (agent: string) => agent === agentId ? { tenantId: agent } : null,
  } as ImageUploadRepository;
  const service = new ImageUploadService(repository, config);
  await assert.rejects(service.createLogoUploadAuth("another-agent"), { statusCode: 404 });
  const auth = await service.createLogoUploadAuth(agentId);
  assert.equal(auth.folder, `/tenant-websites/${agentId}/logo`);
  assert.equal(auth.signature, createHmac("sha1", "private_test_key").update(`${auth.token}${auth.expire}`).digest("hex"));
});

test("logo confirmation verifies ownership and saves the ImageKit URL", async () => {
  const originalFetch = globalThis.fetch;
  const saved: Array<{ agent: string; url: string }> = [];
  const repository = {
    findWebsite: async () => ({ tenantId: agentId }),
    updateWebsiteLogo: async (agent: string, url: string) => {
      saved.push({ agent, url });
      return { count: 1 };
    },
  } as ImageUploadRepository;
  const service = new ImageUploadService(repository, config);
  let filePath = "/tenant-websites/another-agent/logo/foreign.png";
  globalThis.fetch = async () => new Response(JSON.stringify({
    fileId: "logo-file", filePath, fileType: "image", mime: "image/png", size: 1234,
  }), { status: 200 });
  try {
    await assert.rejects(service.confirmLogo(agentId, "logo-file"), { statusCode: 403 });
    assert.equal(saved.length, 0);
    filePath = `/tenant-websites/${agentId}/logo/my logo.png`;
    const result = await service.confirmLogo(agentId, "logo-file");
    assert.deepEqual(result, { logoUrl: `https://ik.imagekit.io/example/tenant-websites/${agentId}/logo/my%20logo.png` });
    assert.deepEqual(saved, [{ agent: agentId, url: result.logoUrl }]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("logo repository updates only the authenticated website", async () => {
  let updateArgs: unknown;
  const repository = new ImageUploadRepository({
    tenantWebsite: {
      updateMany: async (args: unknown) => { updateArgs = args; return { count: 1 }; },
    },
  } as unknown as DatabaseService);
  await repository.updateWebsiteLogo(agentId, "https://ik.imagekit.io/example/logo.png");
  assert.deepEqual(updateArgs, {
    where: { tenantId: agentId },
    data: { logoUrl: "https://ik.imagekit.io/example/logo.png" },
  });
});
