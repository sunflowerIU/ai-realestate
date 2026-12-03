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
const folder = `/properties/${agentId}/${propertyId}`;
const config = {
  get: (key: string) => ({
    IMAGEKIT_PRIVATE_KEY: "private_test_key",
    IMAGEKIT_PUBLIC_KEY: "public_test_key",
    IMAGEKIT_URL_ENDPOINT: "https://ik.imagekit.io/example",
  })[key as "IMAGEKIT_PRIVATE_KEY" | "IMAGEKIT_PUBLIC_KEY" | "IMAGEKIT_URL_ENDPOINT"],
} as ConfigService<Environment, true>;

test("upload auth requires an owned property and signs a short lived token", async () => {
  const repository = {
    findProperty: async (agent: string, property: string) => agent === agentId && property === propertyId ? { id: propertyId } : null,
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

test("confirmation verifies ImageKit file ownership and persists its actual metadata", async () => {
  const originalFetch = globalThis.fetch;
  const stored: Array<{ objectKey: string; contentType: string; size: bigint }> = [];
  const repository = {
    findProperty: async () => ({ id: propertyId }),
    add: async (_agent: string, _property: string, objectKey: string, contentType: string, size: bigint) => {
      stored.push({ objectKey, contentType, size });
      return { kind: "created", image: { id: "image-1", objectKey, contentType, fileSizeBytes: size, position: 1, isCover: true } };
    },
  } as unknown as ImageUploadRepository;
  const service = new ImageUploadService(repository, config);
  let filePath = "/properties/another-agent/other-property/foreign.jpg";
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
