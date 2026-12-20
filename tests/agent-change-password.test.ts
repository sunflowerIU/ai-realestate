import assert from "node:assert/strict";
import { test } from "node:test";
import { AuthService } from "../src/modules/auth/auth.service.js";
import { PasswordService } from "../src/modules/auth/password.service.js";
import { changePasswordSchema } from "../src/modules/auth/schemas/change-password.schema.js";
import { AuthGuard } from "../src/modules/auth/guards/auth.guard.js";
import { UsersRepository } from "../src/modules/users/users.repository.js";
import type { UsersService } from "../src/modules/users/users.service.js";
import type { DatabaseService } from "../src/database/database.service.js";
import type { JwtService } from "@nestjs/jwt";
import type { Reflector } from "@nestjs/core";
import type { ExecutionContext } from "@nestjs/common";
import type { RefreshSessionRepository } from "../src/modules/auth/refresh-session-repository.js";

test("password change requires both passwords and validates the new one", () => {
  assert.equal(changePasswordSchema.safeParse({ newPassword: "newpassword" }).success, false);
  assert.equal(changePasswordSchema.safeParse({ currentPassword: "old", newPassword: "short" }).success, false);
  assert.equal(changePasswordSchema.safeParse({ currentPassword: "old", newPassword: "newpassword" }).success, true);
});

test("wrong current password leaves the stored password unchanged", async () => {
  const passwords = new PasswordService();
  const originalHash = await passwords.hash("originalpassword");
  let writes = 0;
  const users = {
    findById: async () => ({ id: "agent-a", role: "AGENT", status: "ACTIVE", passwordHash: originalHash }),
    changeAgentPassword: async () => { writes++; return true; },
  } as unknown as UsersService;
  const auth = new AuthService(users, passwords, null!, null!, null!, null!);

  await assert.rejects(
    auth.changePassword("agent-a", { currentPassword: "wrongpassword", newPassword: "newpassword" }),
    (error: unknown) => error instanceof Error && error.message === "Current password is incorrect",
  );
  assert.equal(writes, 0);
});

test("password update checks the old hash and revokes sessions in one transaction", async () => {
  const events: string[] = [];
  const tx = {
    user: {
      updateMany: async ({ where, data }: {
        where: { id: string; role: string; status: string; passwordHash: string };
        data: { passwordHash: string };
      }) => {
        events.push(`update:${where.id}:${where.role}:${where.status}:${where.passwordHash}:${data.passwordHash}`);
        return { count: 1 };
      },
    },
    refreshSession: {
      updateMany: async ({ where }: { where: { userId: string } }) => {
        events.push(`revoke:${where.userId}`);
      },
    },
  };
  const db = { transaction: async (fn: (transaction: typeof tx) => Promise<unknown>) => fn(tx) } as unknown as DatabaseService;
  const repository = new UsersRepository(db);

  assert.equal(await repository.changeAgentPassword("agent-a", "old-hash", "new-hash"), true);
  assert.deepEqual(events, ["update:agent-a:AGENT:ACTIVE:old-hash:new-hash", "revoke:agent-a"]);
});

test("concurrent password update does not revoke sessions twice", async () => {
  let revocations = 0;
  const tx = {
    user: { updateMany: async () => ({ count: 0 }) },
    refreshSession: { updateMany: async () => { revocations++; } },
  };
  const db = { transaction: async (fn: (transaction: typeof tx) => Promise<unknown>) => fn(tx) } as unknown as DatabaseService;
  assert.equal(await new UsersRepository(db).changeAgentPassword("agent-a", "old", "new"), false);
  assert.equal(revocations, 0);
});

test("revoked sessions cannot use an existing access token", async () => {
  const jwt = { verifyAsync: async () => ({ sub: "agent-a", sessionId: "session-a", role: "AGENT" }) } as unknown as JwtService;
  const reflector = { getAllAndOverride: () => false } as unknown as Reflector;
  const sessions = {
    findById: async () => ({ userId: "agent-a", revokedAt: new Date(), expiresAt: new Date(Date.now() + 60_000) }),
  } as unknown as RefreshSessionRepository;
  const request = { headers: { authorization: "Bearer token" } };
  const context = {
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;

  await assert.rejects(new AuthGuard(jwt, reflector, sessions).canActivate(context));
  assert.equal("auth" in request, false);
});
