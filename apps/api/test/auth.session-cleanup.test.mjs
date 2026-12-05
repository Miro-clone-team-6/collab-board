import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import { ScheduleModule, SchedulerRegistry } from "@nestjs/schedule";
import { Test } from "@nestjs/testing";
import {
  CLEANUP_JOB_NAME,
  RefreshSessionCleanupService,
} from "../dist/modules/auth/refresh-session-cleanup.service.js";
import { PrismaService } from "../dist/prisma/prisma.service.js";
import { USER_ID } from "./auth-app.mjs";

const HOUR = 60 * 60 * 1000;

function session(overrides) {
  return {
    userId: USER_ID,
    tokenHash: "hash",
    userAgent: null,
    ip: null,
    expiresAt: new Date(Date.now() + HOUR),
    revokedAt: null,
    ...overrides,
  };
}

// Удаление идёт одним deleteMany, поэтому заглушка повторяет только его
// фильтр по expiresAt.
function createPrismaStub(sessions) {
  const store = sessions.map((row) => ({ ...row }));

  return {
    sessions: store,
    refreshSession: {
      deleteMany: async ({ where }) => {
        const limit = where.expiresAt.lte.getTime();
        const kept = store.filter((row) => row.expiresAt.getTime() > limit);
        const count = store.length - kept.length;
        store.splice(0, store.length, ...kept);
        return { count };
      },
    },
  };
}

function createService(sessions) {
  const prisma = createPrismaStub(sessions);
  return { prisma, service: new RefreshSessionCleanupService(prisma) };
}

test("refresh session cleanup", async (t) => {
  await t.test("removes expired rows and reports how many", async () => {
    const { prisma, service } = createService([
      session({ tokenHash: "expired", expiresAt: new Date(Date.now() - HOUR) }),
      session({
        tokenHash: "expired-and-revoked",
        expiresAt: new Date(Date.now() - HOUR),
        revokedAt: new Date(),
      }),
      session({ tokenHash: "alive" }),
    ]);

    assert.equal(await service.removeDeadSessions(), 2);
    assert.deepEqual(
      prisma.sessions.map((row) => row.tokenHash),
      ["alive"],
    );
  });

  await t.test("keeps a revoked row until its own expiry", async () => {
    const { prisma, service } = createService([
      session({ tokenHash: "revoked", revokedAt: new Date() }),
    ]);

    assert.equal(await service.removeDeadSessions(), 0);
    assert.equal(
      prisma.sessions.length,
      1,
      "отозванная строка — детектор кражи, до истечения срока она нужна",
    );
  });

  await t.test("nothing to delete is not an error", async () => {
    const { service } = createService([]);

    assert.equal(await service.removeDeadSessions(), 0);
  });

  await t.test("the job is registered in the scheduler", async (t) => {
    const { prisma } = createService([]);
    const module = await Test.createTestingModule({
      imports: [ScheduleModule.forRoot()],
      providers: [RefreshSessionCleanupService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    const app = await module.init();
    t.after(() => app.close());

    // Без этой проверки забытый провайдер или forRoot дал бы задачу,
    // которая просто никогда не запускается.
    assert.ok(app.get(SchedulerRegistry).getCronJob(CLEANUP_JOB_NAME));
  });
});
