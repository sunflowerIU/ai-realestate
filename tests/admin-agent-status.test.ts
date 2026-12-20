import assert from "node:assert/strict";
import { test } from "node:test";
import { UsersRepository } from "../src/modules/users/users.repository.js";
import type { DatabaseService } from "../src/database/database.service.js";

test("suspension and session revocation share one transaction", async () => {
  const operations: string[] = [];
  const tx = {
    user: {
      updateMany: async ({ where, data }: { where: { id: string; role: string }; data: { status: string } }) => {
        operations.push(`status:${where.id}:${where.role}:${data.status}`);
        return { count: 1 };
      },
      findUniqueOrThrow: async () => ({ id: "agent-a", status: "SUSPENDED" }),
    },
    refreshSession: {
      updateMany: async ({ where }: { where: { userId: string } }) => {
        operations.push(`revoke:${where.userId}`);
        return { count: 2 };
      },
    },
  };
  const db = { transaction: async (fn: (transaction: typeof tx) => Promise<unknown>) => fn(tx) } as unknown as DatabaseService;
  const repository = new UsersRepository(db);
  await repository.setAgentStatus("agent-a", "SUSPENDED");
  assert.deepEqual(operations, ["status:agent-a:AGENT:SUSPENDED", "revoke:agent-a"]);
});

test("credential changes target agents and revoke refresh sessions atomically", async () => {
  const operations: string[] = [];
  const tx = {
    user: {
      updateMany: async ({ where, data }: { where: { id: string; role: string }; data: { email?: string; passwordHash?: string } }) => {
        operations.push(`update:${where.id}:${where.role}:${data.email}:${data.passwordHash}`);
        return { count: 1 };
      },
      findUniqueOrThrow: async () => ({ id: "agent-a", email: "new@example.com" }),
    },
    refreshSession: {
      updateMany: async ({ where }: { where: { userId: string } }) => {
        operations.push(`revoke:${where.userId}`);
        return { count: 1 };
      },
    },
  };
  const db = { transaction: async (fn: (transaction: typeof tx) => Promise<unknown>) => fn(tx) } as unknown as DatabaseService;
  const repository = new UsersRepository(db);
  const result = await repository.updateAgentCredentials("agent-a", {
    email: "new@example.com",
    passwordHash: "hashed",
  });
  assert.deepEqual(operations, [
    "update:agent-a:AGENT:new@example.com:hashed",
    "revoke:agent-a",
  ]);
  assert.deepEqual(result, { id: "agent-a", email: "new@example.com" });
});
