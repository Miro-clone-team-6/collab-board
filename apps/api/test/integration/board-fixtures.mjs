import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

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
