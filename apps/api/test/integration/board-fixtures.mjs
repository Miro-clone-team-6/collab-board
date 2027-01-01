import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { startBoardsApp } from "../boards-app.mjs";

export async function fixture(db) {
  const [owner, editor, viewer, stranger] = await Promise.all(
    ["owner", "editor", "viewer", "stranger"].map(async (name) => {
      const user = await db.user.create({
        data: { name, email: `${randomUUID()}@example.org`, passwordHash: "unused" },
      });
      return user.id;
    }),
  );
  const { id } = await db.board.create({
    data: {
      ownerId: owner,
      title: "Initial",
      members: {
        create: [
          { userId: editor, role: "editor" },
          { userId: viewer, role: "viewer" },
        ],
      },
    },
  });
  return { owner, editor, viewer, stranger, id };
}

export async function backendPid(tx) {
  const [row] = await tx.$queryRaw`SELECT pg_backend_pid() AS pid`;
  return row.pid;
}

// Сохраняем PID именно той транзакции, которую открывает репозиторий.
export function trackTransaction(db) {
  let pid;
  return {
    get pid() {
      return pid;
    },
    client: {
      $transaction: (callback, options) =>
        db.$transaction(async (tx) => {
          pid = await backendPid(tx);
          return callback(tx);
        }, options),
    },
  };
}

async function waitForBlockedBy(db, blockerPids, waiter) {
  const deadline = Date.now() + 1500;
  while (Date.now() < deadline) {
    if (waiter.pid !== undefined) {
      const [row] = await db.$queryRaw`
        SELECT pg_blocking_pids(${waiter.pid}::int) && ${blockerPids()}::int[] AS blocked
      `;
      if (row.blocked) return;
    }
    await delay(10);
  }
  assert.fail(`PostgreSQL did not observe transaction ${waiter.pid} blocked by ${blockerPids()}`);
}

export async function waitForLock(db, blockerPid, waiter) {
  await waitForBlockedBy(db, () => [blockerPid], waiter);
}

// Ставит две транзакции в очередь за удерживаемым замком в заданном порядке.
// Второй ждущий встает за первым, поэтому его блокирует держатель или первый.
// Возвращает незавершенные промисы: ждать их нужно после освобождения замка.
export async function queueBehindLock(db, holderPid, first, second) {
  const firstResult = first.start();
  firstResult.catch(() => {});
  await waitForLock(db, holderPid, first.waiter);
  const secondResult = second.start();
  secondResult.catch(() => {});
  await waitForBlockedBy(db, () => [holderPid, first.waiter.pid], second.waiter);
  return [firstResult, secondResult];
}

// Отдельное приложение, у транзакций которого виден PID соединения.
export async function trackedApp(t, db) {
  const waiter = trackTransaction(db);
  const prisma = new Proxy(db, {
    get(target, property) {
      if (property === "$transaction") {
        return (argument, options) =>
          typeof argument === "function"
            ? waiter.client.$transaction(argument, options)
            : target.$transaction(argument, options);
      }
      const value = target[property];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return { ...(await startBoardsApp(t, prisma)), waiter };
}

// Держит замок доски, пока выполняется callback.
export const holdingBoardLock = (db, boardId, callback) =>
  db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM boards WHERE id = ${boardId} FOR UPDATE`;
      return callback(await backendPid(tx), tx);
    },
    { timeout: 10000 },
  );
