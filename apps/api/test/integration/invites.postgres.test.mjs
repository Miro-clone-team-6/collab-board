import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { inspect } from "node:util";
import { BoardCardSchema } from "@packages/contracts";
import { PrismaClient } from "../../dist/generated/prisma/client.js";
import { createPrismaAdapter } from "../../dist/prisma/prisma.adapter.js";
import { startBoardsApp } from "../boards-app.mjs";
import {
  backendPid,
  fixture,
  queueBehindLock,
  trackTransaction,
  waitForLock,
} from "./board-fixtures.mjs";
import { startPostgres } from "./postgres.mjs";

const DAY = 24 * 60 * 60 * 1000;
const acceptPath = "/api/v1/invites/accept";
const invitesPath = (boardId) => `/api/v1/boards/${boardId}/invites`;
const sha256 = (value) => createHash("sha256").update(value).digest("hex");

// Приглашение кладется в БД напрямую (research.md R1), поэтому тесты принятия
// не зависят от эндпоинта создания и могут задавать любой срок и отзыв.
async function seedInvite(db, { id: boardId, owner }, data = {}) {
  const token = randomBytes(32).toString("base64url");
  const invite = await db.boardInvite.create({
    data: {
      boardId,
      createdById: owner,
      tokenHash: sha256(token),
      role: "editor",
      expiresAt: new Date(Date.now() + DAY),
      ...data,
    },
  });
  return { ...invite, token };
}

const accept = (request, userId, token) => request("POST", acceptPath, { userId, body: { token } });

const memberOf = (db, boardId, userId) =>
  db.boardMember.findUnique({ where: { boardId_userId: { boardId, userId } } });

async function newUser(db) {
  const { id } = await db.user.create({
    data: { name: "guest", email: `${randomUUID()}@example.org`, passwordHash: "unused" },
  });
  return id;
}

// Отдельное приложение, у транзакций которого виден PID соединения.
async function trackedApp(t, db) {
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
  const { request } = await startBoardsApp(t, prisma);
  return { request, waiter };
}

// Держит замок доски, пока выполняется callback.
const holdingBoardLock = (db, boardId, callback) =>
  db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM boards WHERE id = ${boardId} FOR UPDATE`;
      return callback(await backendPid(tx), tx);
    },
    { timeout: 10000 },
  );

test("board invites on PostgreSQL", async (t) => {
  const url = await startPostgres(t);
  const db = new PrismaClient({ adapter: createPrismaAdapter(url) });
  const { app, request } = await startBoardsApp(t, db);

  try {
    await t.test("owner creates a link and only the hash of its secret is stored", async () => {
      const board = await fixture(db);
      const tokens = [];
      for (const role of ["editor", "viewer"]) {
        const response = await request("POST", invitesPath(board.id), {
          userId: board.owner,
          body: { role },
        });
        assert.equal(response.status, 201);
        const { token, ...invite } = response.body;
        // 32 случайных байта в base64url.
        assert.match(token, /^[A-Za-z0-9_-]{43,}$/);
        tokens.push(token);
        const row = await db.boardInvite.findUniqueOrThrow({ where: { id: invite.id } });
        assert.equal(row.tokenHash, sha256(token));
        assert.equal(Object.values(row).includes(token), false);
        assert.equal(row.boardId, board.id);
        assert.equal(row.createdById, board.owner);
        assert.equal(row.role, role);
        assert.deepEqual(invite, {
          id: row.id,
          role,
          status: "active",
          createdAt: row.createdAt.toISOString(),
          expiresAt: row.expiresAt.toISOString(),
          revokedAt: null,
        });
      }
      assert.notEqual(tokens[0], tokens[1]);
    });

    await t.test("a link expires in 1, 7 or 30 days, 7 by default", async () => {
      const board = await fixture(db);
      for (const [expiresInDays, days] of [
        [1, 1],
        [7, 7],
        [30, 30],
        [undefined, 7],
      ]) {
        const before = Date.now();
        const response = await request("POST", invitesPath(board.id), {
          userId: board.owner,
          body: { role: "viewer", expiresInDays },
        });
        assert.equal(response.status, 201);
        const lifetime = Date.parse(response.body.expiresAt) - before;
        assert.ok(Math.abs(lifetime - days * DAY) < 10_000, `${days} days, got ${lifetime} ms`);
      }
    });

    await t.test("only the owner of an active board can create a link", async () => {
      const board = await fixture(db);
      const deleted = await fixture(db);
      await db.board.update({ where: { id: deleted.id }, data: { deletedAt: new Date() } });
      for (const [userId, boardId, status, code] of [
        [board.editor, board.id, 403, "BOARD_FORBIDDEN"],
        [board.viewer, board.id, 403, "BOARD_FORBIDDEN"],
        [board.stranger, board.id, 404, "BOARD_NOT_FOUND"],
        [board.owner, randomUUID(), 404, "BOARD_NOT_FOUND"],
        [deleted.owner, deleted.id, 404, "BOARD_NOT_FOUND"],
      ]) {
        const response = await request("POST", invitesPath(boardId), {
          userId,
          body: { role: "editor" },
        });
        assert.equal(response.status, status);
        assert.equal(response.body.error, code);
      }
      assert.equal(
        await db.boardInvite.count({ where: { boardId: { in: [board.id, deleted.id] } } }),
        0,
      );
    });

    await t.test("accepting a link gives several users its role and lists the board", async () => {
      const board = await fixture(db);
      const before = await db.board.findUniqueOrThrow({ where: { id: board.id } });
      const invite = await seedInvite(db, board, { role: "viewer" });
      for (const userId of [board.stranger, await newUser(db)]) {
        const response = await accept(request, userId, invite.token);
        assert.equal(response.status, 200);
        assert.deepEqual(response.body, BoardCardSchema.parse(response.body));
        assert.equal(response.body.id, board.id);
        assert.equal(response.body.role, "viewer");
        const member = await memberOf(db, board.id, userId);
        assert.equal(member.role, "viewer");
        assert.equal(member.inviteId, invite.id);
        const list = await request("GET", "/api/v1/boards", { userId });
        assert.deepEqual(list.body, [response.body]);
      }
      assert.deepEqual(await db.board.findUniqueOrThrow({ where: { id: board.id } }), before);
    });

    await t.test("accepting again never duplicates or changes a membership", async () => {
      const board = await fixture(db);
      const first = await seedInvite(db, board, { role: "editor" });
      const other = await seedInvite(db, board, { role: "viewer" });
      for (const { token } of [first, first, other]) {
        const response = await accept(request, board.stranger, token);
        assert.equal(response.status, 200);
        assert.equal(response.body.role, "editor");
      }
      const member = await memberOf(db, board.id, board.stranger);
      assert.equal(member.inviteId, first.id);
      assert.equal(await db.boardMember.count({ where: { boardId: board.id } }), 3);

      const byViewer = await accept(request, board.viewer, first.token);
      assert.equal(byViewer.status, 200);
      assert.equal(byViewer.body.role, "viewer");
      assert.equal((await memberOf(db, board.id, board.viewer)).inviteId, null);
    });

    await t.test("the owner stays the owner and gets no membership row", async () => {
      const board = await fixture(db);
      const invite = await seedInvite(db, board, { role: "viewer" });
      const response = await accept(request, board.owner, invite.token);
      assert.equal(response.status, 200);
      assert.equal(response.body.role, "owner");
      assert.equal(await memberOf(db, board.id, board.owner), null);
    });

    await t.test("every unusable link gets the same refusal and grants nothing", async (t) => {
      const refusals = [];
      const refused = async (userId, boardId, token) => {
        const response = await accept(request, userId, token);
        assert.equal(response.status, 404);
        assert.equal(response.body.error, "INVITE_NOT_FOUND");
        assert.equal(await memberOf(db, boardId, userId), null);
        refusals.push(response.body);
      };
      const revoke = (_board, invite) =>
        db.boardInvite.update({ where: { id: invite.id }, data: { revokedAt: new Date() } });

      for (const [name, spoil] of [
        ["revoked", revoke],
        [
          "expired",
          (_board, invite) =>
            db.boardInvite.update({
              where: { id: invite.id },
              data: { expiresAt: new Date(Date.now() - 1000) },
            }),
        ],
        [
          "without an expiry date",
          (_board, invite) =>
            db.boardInvite.update({ where: { id: invite.id }, data: { expiresAt: null } }),
        ],
        [
          "of a deleted board",
          (board) => db.board.update({ where: { id: board.id }, data: { deletedAt: new Date() } }),
        ],
      ]) {
        await t.test(`a link ${name}`, async () => {
          const board = await fixture(db);
          const invite = await seedInvite(db, board);
          assert.equal((await accept(request, board.stranger, invite.token)).status, 200);
          await spoil(board, invite);
          await refused(await newUser(db), board.id, invite.token);
        });
      }

      await t.test("an unknown or malformed secret", async () => {
        const board = await fixture(db);
        const invite = await seedInvite(db, board);
        assert.equal((await accept(request, board.stranger, invite.token)).status, 200);
        const userId = await newUser(db);
        for (const token of [
          randomBytes(32).toString("base64url"),
          "not a token!",
          invite.tokenHash,
        ]) {
          await refused(userId, board.id, token);
        }
      });

      await t.test("a revoked link opened by an existing member keeps their access", async () => {
        const board = await fixture(db);
        const invite = await seedInvite(db, board);
        assert.equal((await accept(request, board.stranger, invite.token)).status, 200);
        await revoke(board, invite);
        const response = await accept(request, board.stranger, invite.token);
        assert.equal(response.status, 404);
        assert.equal(response.body.error, "INVITE_NOT_FOUND");
        refusals.push(response.body);
        assert.equal((await memberOf(db, board.id, board.stranger)).role, "editor");
      });

      for (const body of refusals) assert.deepEqual(body, refusals[0]);
    });

    await t.test("two concurrent accepts by one user create one membership", async (t) => {
      const board = await fixture(db);
      const first = await seedInvite(db, board, { role: "editor" });
      const second = await seedInvite(db, board, { role: "viewer" });
      const a = await trackedApp(t, db);
      const b = await trackedApp(t, db);
      const results = await holdingBoardLock(db, board.id, (pid) =>
        queueBehindLock(
          db,
          pid,
          { waiter: a.waiter, start: () => accept(a.request, board.stranger, first.token) },
          { waiter: b.waiter, start: () => accept(b.request, board.stranger, second.token) },
        ),
      );
      for (const response of await Promise.all(results)) {
        assert.equal(response.status, 200);
        assert.equal(response.body.role, "editor");
      }
      assert.equal((await memberOf(db, board.id, board.stranger)).inviteId, first.id);
    });

    for (const [change, lifetime, whileWaiting] of [
      [
        "revoked",
        DAY,
        (tx, id) => tx.boardInvite.update({ where: { id }, data: { revokedAt: new Date() } }),
      ],
      // Срок в БД не меняется: он истекает сам, пока accept стоит в очереди.
      // Ожидание укладывается в lock_timeout (2 с).
      ["expired", 1000, (_tx, _id, expiresAt) => delay(expiresAt - Date.now() + 100)],
    ]) {
      await t.test(
        `a link ${change} while accept waits for the board grants nothing`,
        async (t) => {
          const board = await fixture(db);
          const expiresAt = new Date(Date.now() + lifetime);
          const invite = await seedInvite(db, board, { expiresAt });
          const app = await trackedApp(t, db);
          const userId = await newUser(db);
          let pending;
          await holdingBoardLock(db, board.id, async (pid, tx) => {
            pending = accept(app.request, userId, invite.token);
            pending.catch(() => {});
            await waitForLock(db, pid, app.waiter);
            // Accept начал ждать, пока ссылка еще действовала.
            assert.ok(Date.now() < expiresAt.getTime());
            await whileWaiting(tx, invite.id, expiresAt.getTime());
          });
          const response = await pending;
          assert.equal(response.status, 404);
          assert.equal(response.body.error, "INVITE_NOT_FOUND");
          assert.equal(await memberOf(db, board.id, userId), null);
        },
      );
    }

    for (const order of ["delete before accept", "accept before delete"]) {
      await t.test(`concurrent board deletion: ${order}`, async (t) => {
        const board = await fixture(db);
        const invite = await seedInvite(db, board);
        const a = await trackedApp(t, db);
        const b = await trackedApp(t, db);
        const remove = (app) => ({
          waiter: app.waiter,
          start: () => app.request("DELETE", `/api/v1/boards/${board.id}`, { userId: board.owner }),
        });
        const join = (app) => ({
          waiter: app.waiter,
          start: () => accept(app.request, board.stranger, invite.token),
        });
        const deleteFirst = order === "delete before accept";
        const results = await holdingBoardLock(db, board.id, (pid) =>
          queueBehindLock(
            db,
            pid,
            deleteFirst ? remove(a) : join(a),
            deleteFirst ? join(b) : remove(b),
          ),
        );
        const responses = await Promise.all(results);
        const [deleted, accepted] = deleteFirst ? responses : responses.toReversed();
        assert.equal(deleted.status, 204);
        const member = await memberOf(db, board.id, board.stranger);
        if (deleteFirst) {
          assert.equal(accepted.status, 404);
          assert.equal(accepted.body.error, "INVITE_NOT_FOUND");
          assert.equal(member, null);
        } else {
          assert.equal(accepted.status, 200);
          assert.equal(member.role, "editor");
        }
      });
    }

    await t.test("a board lock held too long returns BOARD_BUSY and writes nothing", async () => {
      const board = await fixture(db);
      const invite = await seedInvite(db, board);
      const attempts = [
        () => accept(request, board.stranger, invite.token),
        () =>
          request("POST", invitesPath(board.id), {
            userId: board.owner,
            body: { role: "viewer" },
          }),
      ];
      for (const attempt of attempts) {
        const response = await holdingBoardLock(db, board.id, attempt);
        assert.equal(response.status, 503);
      }
      assert.equal(await memberOf(db, board.id, board.stranger), null);
      assert.equal(await db.boardInvite.count({ where: { boardId: board.id } }), 1);
      assert.equal((await accept(request, board.stranger, invite.token)).status, 200);
    });

    await t.test("a revoked or expired link is refused without taking the board lock", async () => {
      const board = await fixture(db);
      for (const data of [{ revokedAt: new Date() }, { expiresAt: new Date(Date.now() - 1000) }]) {
        const invite = await seedInvite(db, board, data);
        const response = await holdingBoardLock(db, board.id, () =>
          accept(request, board.stranger, invite.token),
        );
        assert.equal(response.status, 404);
        assert.equal(response.body.error, "INVITE_NOT_FOUND");
      }
    });

    const revoke = (request, board, userId, inviteId) =>
      request("DELETE", `${invitesPath(board.id)}/${inviteId}`, { userId });
    const storedInvite = (id) => db.boardInvite.findUniqueOrThrow({ where: { id } });

    await t.test("the owner sees links newest first with their state and no secrets", async () => {
      const board = await fixture(db);
      const other = await fixture(db);
      await seedInvite(db, other);
      const at = (minutes) => new Date(Date.now() - minutes * 60_000);
      const active = await seedInvite(db, board, { role: "viewer", createdAt: at(1) });
      const expired = await seedInvite(db, board, { createdAt: at(2), expiresAt: at(1) });
      const revoked = await seedInvite(db, board, { createdAt: at(3), revokedAt: at(1) });
      await seedInvite(db, board, { createdAt: at(4), expiresAt: null });

      const response = await request("GET", invitesPath(board.id), { userId: board.owner });
      assert.equal(response.status, 200);
      assert.deepEqual(
        response.body,
        [
          [active, "active"],
          [expired, "expired"],
          [revoked, "revoked"],
        ].map(([invite, status]) => ({
          id: invite.id,
          role: invite.role,
          status,
          createdAt: invite.createdAt.toISOString(),
          expiresAt: invite.expiresAt.toISOString(),
          revokedAt: invite.revokedAt?.toISOString() ?? null,
        })),
      );
    });

    await t.test("revoking is permanent, idempotent and works for expired links", async () => {
      const board = await fixture(db);
      const active = await seedInvite(db, board);
      const expired = await seedInvite(db, board, { expiresAt: new Date(Date.now() - 1000) });
      for (const invite of [active, expired]) {
        assert.equal((await revoke(request, board, board.owner, invite.id)).status, 204);
        const { revokedAt } = await storedInvite(invite.id);
        assert.ok(revokedAt instanceof Date);
        assert.equal((await revoke(request, board, board.owner, invite.id)).status, 204);
        assert.deepEqual((await storedInvite(invite.id)).revokedAt, revokedAt);
      }
      const list = await request("GET", invitesPath(board.id), { userId: board.owner });
      assert.deepEqual(
        list.body.map((invite) => invite.status),
        ["revoked", "revoked"],
      );
    });

    await t.test("only the owner of an active board can list and revoke links", async () => {
      const board = await fixture(db);
      const invite = await seedInvite(db, board);
      const deleted = await fixture(db);
      const hidden = await seedInvite(db, deleted);
      await db.board.update({ where: { id: deleted.id }, data: { deletedAt: new Date() } });
      for (const [userId, target, inviteId, status, code] of [
        [board.editor, board, invite.id, 403, "BOARD_FORBIDDEN"],
        [board.viewer, board, invite.id, 403, "BOARD_FORBIDDEN"],
        [board.stranger, board, invite.id, 404, "BOARD_NOT_FOUND"],
        [deleted.owner, deleted, hidden.id, 404, "BOARD_NOT_FOUND"],
      ]) {
        for (const response of [
          await request("GET", invitesPath(target.id), { userId }),
          await revoke(request, target, userId, inviteId),
        ]) {
          assert.equal(response.status, status);
          assert.equal(response.body.error, code);
        }
      }
      assert.equal((await storedInvite(invite.id)).revokedAt, null);
      assert.equal((await storedInvite(hidden.id)).revokedAt, null);
    });

    await t.test("an invite of another board cannot be revoked through your own", async () => {
      const board = await fixture(db);
      const other = await fixture(db);
      const foreign = await seedInvite(db, other);
      for (const inviteId of [foreign.id, randomUUID()]) {
        const response = await revoke(request, board, board.owner, inviteId);
        assert.equal(response.status, 404);
        assert.equal(response.body.error, "INVITE_NOT_FOUND");
      }
      assert.equal((await storedInvite(foreign.id)).revokedAt, null);
    });

    await t.test("revoking stops new members but keeps existing access", async () => {
      const board = await fixture(db);
      const invite = await seedInvite(db, board, { role: "viewer" });
      assert.equal((await accept(request, board.stranger, invite.token)).status, 200);
      assert.equal((await revoke(request, board, board.owner, invite.id)).status, 204);
      const userId = await newUser(db);
      assert.equal((await accept(request, userId, invite.token)).status, 404);
      assert.equal(await memberOf(db, board.id, userId), null);
      const card = await request("GET", `/api/v1/boards/${board.id}`, { userId: board.stranger });
      assert.equal(card.status, 200);
      assert.equal(card.body.role, "viewer");
    });

    await t.test("links of a restored board work again and can be revoked", async () => {
      const board = await fixture(db);
      const invite = await seedInvite(db, board);
      const setDeleted = (deletedAt) =>
        db.board.update({ where: { id: board.id }, data: { deletedAt } });
      await setDeleted(new Date());
      assert.equal((await accept(request, board.stranger, invite.token)).status, 404);
      await setDeleted(null);
      assert.equal((await accept(request, board.stranger, invite.token)).status, 200);
      assert.equal((await revoke(request, board, board.owner, invite.id)).status, 204);
      assert.equal((await accept(request, await newUser(db), invite.token)).status, 404);
    });

    for (const order of ["revoke before accept", "accept before revoke"]) {
      await t.test(`concurrent revocation: ${order}`, async (t) => {
        const board = await fixture(db);
        const invite = await seedInvite(db, board);
        const a = await trackedApp(t, db);
        const b = await trackedApp(t, db);
        const off = (app) => ({
          waiter: app.waiter,
          start: () => revoke(app.request, board, board.owner, invite.id),
        });
        const join = (app) => ({
          waiter: app.waiter,
          start: () => accept(app.request, board.stranger, invite.token),
        });
        const revokeFirst = order === "revoke before accept";
        const results = await holdingBoardLock(db, board.id, (pid) =>
          queueBehindLock(db, pid, revokeFirst ? off(a) : join(a), revokeFirst ? join(b) : off(b)),
        );
        const responses = await Promise.all(results);
        const [revoked, accepted] = revokeFirst ? responses : responses.toReversed();
        assert.equal(revoked.status, 204);
        assert.equal(accepted.status, revokeFirst ? 404 : 200);
        const member = await memberOf(db, board.id, board.stranger);
        assert.equal(member === null, revokeFirst);
      });
    }

    await t.test("revoking behind a long board lock returns BOARD_BUSY", async () => {
      const board = await fixture(db);
      const invite = await seedInvite(db, board);
      const response = await holdingBoardLock(db, board.id, () =>
        revoke(request, board, board.owner, invite.id),
      );
      assert.equal(response.status, 503);
      assert.equal((await storedInvite(invite.id)).revokedAt, null);
    });

    await t.test("secrets and hashes never reach responses or logs", async (t) => {
      const output = [];
      const record = (...args) => output.push(inspect(args, { depth: 5 }));
      app.useLogger({
        log: record,
        error: record,
        warn: record,
        debug: record,
        verbose: record,
        fatal: record,
      });
      t.after(() => app.useLogger(false));
      for (const stream of [process.stdout, process.stderr]) {
        const write = stream.write;
        t.mock.method(stream, "write", function (chunk, ...rest) {
          output.push(String(chunk));
          return write.call(this, chunk, ...rest);
        });
      }

      const board = await fixture(db);
      const created = await request("POST", invitesPath(board.id), {
        userId: board.owner,
        body: { role: "editor" },
      });
      assert.equal(created.status, 201);
      const { token, ...invite } = created.body;
      const hash = sha256(token);
      assert.equal(JSON.stringify(created.body).includes(hash), false);

      const tooLong = token.padEnd(201, "x");
      const responses = [await accept(request, board.stranger, token)];
      responses.push(await accept(request, board.stranger, token));
      responses.push(await accept(request, board.stranger, tooLong));
      await db.boardInvite.update({ where: { id: invite.id }, data: { revokedAt: new Date() } });
      responses.push(await accept(request, board.stranger, token));
      assert.deepEqual(
        responses.map((response) => response.status),
        [200, 200, 400, 404],
      );

      for (const text of [
        ...responses.map((response) => JSON.stringify(response.body)),
        ...output,
      ]) {
        assert.equal(text.includes(token), false, "secret leaked");
        assert.equal(text.includes(hash), false, "hash leaked");
      }
    });
  } finally {
    await db.$disconnect();
  }
});
