import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import {
  BoardCardSchema,
  BoardListQuerySchema,
  BoardListResponseSchema,
} from "@packages/contracts";
import { io } from "socket.io-client";
import { PrismaClient } from "../../dist/generated/prisma/client.js";
import { BoardAccessService } from "../../dist/modules/boards/board-access.service.js";
import { BoardAccessChanges } from "../../dist/modules/boards/board-access-changes.js";
import { BoardsRepository } from "../../dist/modules/boards/boards.repository.js";
import { BoardsService } from "../../dist/modules/boards/boards.service.js";
import { createPrismaAdapter } from "../../dist/prisma/prisma.adapter.js";
import { startBoardsApp } from "../boards-app.mjs";
import { startPostgres } from "./postgres.mjs";

const missing = { code: "BOARD_NOT_FOUND" };
const forbidden = { code: "BOARD_FORBIDDEN" };
const listQuery = BoardListQuerySchema.parse({});

function listed(page) {
  return BoardListResponseSchema.parse(page).items;
}

function service(client) {
  return new BoardsService(
    new BoardsRepository(client),
    new BoardAccessService(),
    new BoardAccessChanges(),
  );
}

async function fixture(db) {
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

async function backendPid(tx) {
  const [row] = await tx.$queryRaw`SELECT pg_backend_pid() AS pid`;
  return row.pid;
}

// Сохраняем PID именно той транзакции, которую открывает репозиторий.
function trackTransaction(db) {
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

async function waitForLock(db, blockerPid, waiter) {
  const deadline = Date.now() + 1500;
  while (Date.now() < deadline) {
    if (waiter.pid !== undefined) {
      const [row] = await db.$queryRaw`
        SELECT ${blockerPid}::int = ANY(pg_blocking_pids(${waiter.pid}::int)) AS blocked
      `;
      if (row.blocked) return;
    }
    await delay(10);
  }
  assert.fail(`PostgreSQL did not observe transaction ${waiter.pid} blocked by ${blockerPid}`);
}

test("board operations on PostgreSQL", async (t) => {
  const url = await startPostgres(t);
  const db = new PrismaClient({
    adapter: createPrismaAdapter(url),
    log: [{ emit: "event", level: "query" }],
  });
  const queries = [];
  db.$on("query", ({ query }) => queries.push(query));
  const boards = service(db);

  try {
    await t.test("HTTP board lifecycle and access matrix with real memberships", async (t) => {
      const { owner, editor, viewer, stranger } = await fixture(db);
      const { request } = await startBoardsApp(t, db);
      const path = "/api/v1/boards";
      const created = await request("POST", path, {
        userId: owner,
        body: { title: "  Initial  " },
      });
      assert.equal(created.status, 201);
      const card = BoardCardSchema.parse(created.body);
      assert.deepEqual(created.body, card);
      assert.equal(card.title, "Initial");
      assert.equal(card.role, "owner");
      const url = `${path}/${card.id.toUpperCase()}`;
      assert.deepEqual(await request("GET", url, { userId: owner }), { status: 200, body: card });
      await db.boardMember.createMany({
        data: [
          { boardId: card.id, userId: editor, role: "editor" },
          { boardId: card.id, userId: viewer, role: "viewer" },
        ],
      });
      for (const [userId, role] of [
        [owner, "owner"],
        [editor, "editor"],
        [viewer, "viewer"],
      ]) {
        const expected = { ...card, role };
        assert.deepEqual(await request("GET", url, { userId }), { status: 200, body: expected });
        const list = await request("GET", path, { userId });
        assert.equal(list.status, 200);
        assert.deepEqual(
          listed(list.body).find((entry) => entry.id === card.id),
          expected,
        );
      }
      assert.deepEqual(await request("GET", path, { userId: stranger }), {
        status: 200,
        body: { items: [], nextCursor: null },
      });
      const hidden = await request("GET", `${path}/${randomUUID()}`, { userId: owner });
      assert.equal(hidden.status, 404);
      assert.equal(hidden.body.error, missing.code);
      for (const method of ["GET", "PATCH", "DELETE"]) {
        const body = method === "PATCH" ? { title: "Denied" } : undefined;
        assert.deepEqual(await request(method, url, { userId: stranger, body }), hidden);
      }
      for (const [userId, method] of [
        [viewer, "PATCH"],
        [viewer, "DELETE"],
        [editor, "DELETE"],
      ]) {
        const body = method === "PATCH" ? { title: "Denied" } : undefined;
        const denied = await request(method, url, { userId, body });
        assert.equal(denied.status, 403);
        assert.equal(denied.body.error, forbidden.code);
      }
      assert.deepEqual(await request("GET", url, { userId: owner }), { status: 200, body: card });
      for (const [userId, role] of [
        [editor, "editor"],
        [owner, "owner"],
      ]) {
        const renamed = await request("PATCH", url, { userId, body: { title: `  ${role}  ` } });
        assert.equal(renamed.status, 200);
        assert.deepEqual(renamed.body, BoardCardSchema.parse(renamed.body));
        assert.equal(renamed.body.title, role);
        assert.equal(renamed.body.role, role);
        assert.deepEqual(await request("GET", url, { userId }), renamed);
      }
      assert.deepEqual(await request("DELETE", url, { userId: owner }), {
        status: 204,
        body: undefined,
      });
      for (const userId of [owner, editor, viewer]) {
        assert.deepEqual(await request("GET", url, { userId }), hidden);
        const list = await request("GET", path, { userId });
        assert.equal(
          listed(list.body).some((entry) => entry.id === card.id),
          false,
        );
      }
    });

    await t.test(
      "creation assigns ownership without a membership and returns a public card",
      async () => {
        const { stranger } = await fixture(db);
        assert.deepEqual(await boards.list(stranger, listQuery), { items: [], nextCursor: null });
        const card = await boards.create(stranger, { title: "New" });
        const row = await db.board.findUniqueOrThrow({
          where: { id: card.id },
          include: { members: true },
        });
        assert.equal(row.ownerId, stranger);
        assert.deepEqual(row.members, []);
        assert.deepEqual(card, {
          id: row.id,
          title: "New",
          updatedAt: row.updatedAt.toISOString(),
          role: "owner",
        });
        assert.deepEqual(await boards.list(stranger, listQuery), {
          items: [card],
          nextCursor: null,
        });
        assert.deepEqual(await boards.getById(stranger, card.id), card);
      },
    );

    await t.test("lists visible boards in stable order with bounded query count", async () => {
      const { owner, editor, id } = await fixture(db);
      const older = new Date("2020-01-01T00:00:00Z");
      const own = await db.board.create({
        data: {
          ownerId: editor,
          title: "Own",
          updatedAt: older,
          members: { create: { userId: editor, role: "viewer" } },
        },
      });
      const shared = await db.board.create({
        data: {
          ownerId: owner,
          title: "Shared",
          updatedAt: older,
          members: { create: { userId: editor, role: "viewer" } },
        },
      });
      await boards.create(owner, { title: "Private" });
      queries.length = 0;
      const page = await boards.list(editor, listQuery);
      const cards = page.items;
      const selects = queries.filter((sql) => /^SELECT/i.test(sql));
      assert.ok(selects.length > 0 && selects.length <= 2, selects.join("\n"));
      assert.deepEqual(
        cards.map((card) => card.id),
        [id, ...[own.id, shared.id].sort()],
      );
      assert.equal(page.nextCursor, null);
      assert.equal(cards[0].role, "editor");
      assert.equal(cards.find((card) => card.id === own.id).role, "owner");
      assert.equal(cards.find((card) => card.id === shared.id).role, "viewer");
      for (const card of cards) assert.deepEqual(BoardCardSchema.parse(card), card);
    });

    await t.test("repository selects only the requesting user's membership", async () => {
      const { owner, editor, id } = await fixture(db);
      const repository = new BoardsRepository(db);
      const expected = [{ userId: editor, role: "editor" }];
      assert.deepEqual((await repository.list(editor, listQuery, undefined))[0].members, expected);
      assert.deepEqual((await repository.findActive(id, editor)).members, expected);
      assert.deepEqual((await repository.findActive(id, owner)).members, []);
    });

    for (const method of ["list", "getById"]) {
      await t.test(
        `${method} reads a consistent snapshot during concurrent membership revocation`,
        async () => {
          const { editor, id } = await fixture(db);
          const adapter = createPrismaAdapter(url);
          const connect = adapter.connect.bind(adapter);
          let boardRead = false;
          let revoked = false;
          adapter.connect = async () => {
            const connection = await connect();
            const startTransaction = connection.startTransaction.bind(connection);
            connection.startTransaction = async (isolationLevel) => {
              const transaction = await startTransaction(isolationLevel);
              const queryRaw = transaction.queryRaw.bind(transaction);
              transaction.queryRaw = async (query) => {
                // Prisma загружает отношение отдельным SELECT после выборки досок.
                if (
                  !revoked &&
                  query.sql.startsWith("SELECT") &&
                  query.sql.includes('FROM "public"."board_members" WHERE')
                ) {
                  assert.ok(boardRead, "board SELECT must complete before revocation");
                  await db.boardMember.delete({
                    where: { boardId_userId: { boardId: id, userId: editor } },
                  });
                  revoked = true;
                }
                const result = await queryRaw(query);
                if (
                  query.sql.startsWith("SELECT") &&
                  query.sql.includes('FROM "public"."boards" WHERE')
                ) {
                  boardRead = true;
                }
                return result;
              };
              return transaction;
            };
            return connection;
          };
          const reader = new PrismaClient({ adapter });
          try {
            const boards = service(reader);
            const cards =
              method === "list"
                ? (await boards.list(editor, listQuery)).items
                : [await boards.getById(editor, id)];
            assert.ok(revoked, "membership must be revoked between the two SELECTs");
            assert.deepEqual(
              cards.map(({ id, role }) => ({ id, role })),
              [{ id, role: "editor" }],
            );
            if (method === "list") {
              assert.deepEqual(await boards.list(editor, listQuery), {
                items: [],
                nextCursor: null,
              });
            } else {
              await assert.rejects(boards.getById(editor, id), missing);
            }
          } finally {
            await reader.$disconnect();
          }
        },
      );
    }

    await t.test(
      "HTTP write lock timeouts return 503 and strangers do not wait for board locks",
      async (t) => {
        const { owner, editor, stranger, id } = await fixture(db);
        const { request } = await startBoardsApp(t, db);
        const path = `/api/v1/boards/${id}`;
        const original = await db.board.findUniqueOrThrow({ where: { id } });

        await db.$transaction(
          async (tx) => {
            await tx.$queryRaw`SELECT id FROM boards WHERE id = ${id} FOR UPDATE`;
            for (const method of ["PATCH", "DELETE"]) {
              const denied = await request(method, path, {
                userId: stranger,
                body: method === "PATCH" ? { title: "Denied" } : undefined,
              });
              assert.equal(denied.status, 404);
              assert.equal(denied.body.error, missing.code);
            }
            const busy = await request("PATCH", path, { userId: owner, body: { title: "Busy" } });
            assert.deepEqual(busy, {
              status: 503,
              body: { statusCode: 503, message: "Service Unavailable" },
            });
          },
          { timeout: 10000 },
        );

        await db.$transaction(
          async (tx) => {
            await tx.$queryRaw`SELECT "userId" FROM board_members WHERE "boardId" = ${id} AND "userId" = ${editor} FOR UPDATE`;
            const busy = await request("PATCH", path, { userId: editor, body: { title: "Busy" } });
            assert.deepEqual(busy, {
              status: 503,
              body: { statusCode: 503, message: "Service Unavailable" },
            });
          },
          { timeout: 10000 },
        );

        // UPDATE мягкого удаления проверяет внешний ключ deletedById.
        await db.$transaction(
          async (tx) => {
            await tx.$queryRaw`SELECT id FROM users WHERE id = ${owner} FOR UPDATE`;
            const busy = await request("DELETE", path, { userId: owner });
            assert.deepEqual(busy, {
              status: 503,
              body: { statusCode: 503, message: "Service Unavailable" },
            });
          },
          { timeout: 10000 },
        );

        assert.deepEqual(await db.board.findUniqueOrThrow({ where: { id } }), original);
        const retry = await request("PATCH", path, { userId: editor, body: { title: "Retry" } });
        assert.equal(retry.status, 200);
        assert.equal(retry.body.title, "Retry");
      },
    );

    await t.test(
      "owner and editor rename, viewer reads, rejected writes leave the row intact",
      async () => {
        const { owner, editor, viewer, stranger, id } = await fixture(db);
        for (const [user, role] of [
          [owner, "owner"],
          [editor, "editor"],
        ]) {
          const card = await boards.rename(user, id, { title: role });
          assert.deepEqual(card, await boards.getById(user, id));
          assert.equal(card.title, role);
          assert.equal(card.role, role);
        }
        assert.equal((await boards.getById(viewer, id)).role, "viewer");
        const before = await db.board.findUniqueOrThrow({ where: { id } });
        await assert.rejects(boards.rename(viewer, id, { title: "Denied" }), forbidden);
        for (const user of [editor, viewer]) {
          await assert.rejects(boards.remove(user, id), forbidden);
        }
        for (const target of [id, randomUUID()]) {
          await assert.rejects(boards.getById(stranger, target), missing);
          await assert.rejects(boards.rename(stranger, target, { title: "Denied" }), missing);
          await assert.rejects(boards.remove(stranger, target), missing);
        }
        assert.deepEqual(await db.board.findUnique({ where: { id } }), before);
      },
    );

    await t.test("only one delete succeeds and soft deletion preserves memberships", async () => {
      const { owner, editor, viewer, id } = await fixture(db);
      const results = await Promise.allSettled([
        boards.remove(owner, id),
        boards.remove(owner, id),
      ]);
      assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
      assert.equal(
        results.find((result) => result.status === "rejected").reason.code,
        missing.code,
      );
      const row = await db.board.findUniqueOrThrow({ where: { id }, include: { members: true } });
      assert.ok(row.deletedAt instanceof Date);
      assert.equal(row.deletedById, owner);
      assert.equal(row.members.length, 2);
      for (const user of [owner, editor, viewer]) {
        assert.deepEqual(await boards.list(user, listQuery), { items: [], nextCursor: null });
        await assert.rejects(boards.getById(user, id), missing);
        await assert.rejects(boards.rename(user, id, { title: "Denied" }), missing);
        await assert.rejects(boards.remove(user, id), missing);
      }
    });

    await t.test(
      "committed REST deletion disconnects passive sockets, a rolled back write does not",
      async (t) => {
        const { owner, viewer, id } = await fixture(db);
        let abortWrite = true;
        const prisma = db.$extends({
          query: {
            board: {
              async update({ args, query }) {
                const updated = await query(args);
                if (abortWrite && args.data.deletedAt)
                  throw new Error("force rollback after SQL UPDATE");
                return updated;
              },
            },
          },
        });
        const { app, jwt, request } = await startBoardsApp(t, prisma);
        const socket = io(await app.getUrl(), {
          path: "/board-sync",
          transports: ["websocket"],
          auth: { accessToken: jwt.sign({ sub: viewer }) },
          autoConnect: false,
          reconnection: false,
        });
        t.after(() => socket.disconnect());
        const connected = once(socket, "connect", { signal: AbortSignal.timeout(5_000) });
        socket.connect();
        await connected;
        const join = () => socket.timeout(5_000).emitWithAck("board.join", { boardId: id });
        const snapshot = {
          ok: true,
          boardId: id,
          role: "viewer",
          snapshot: { elements: [], files: {} },
        };
        assert.deepEqual(await join(), snapshot);

        const path = `/api/v1/boards/${id}`;
        assert.equal((await request("DELETE", path, { userId: owner })).status, 500);
        assert.equal((await db.board.findUniqueOrThrow({ where: { id } })).deletedAt, null);
        assert.deepEqual(await join(), snapshot);

        abortWrite = false;
        const disconnected = once(socket, "disconnect", { signal: AbortSignal.timeout(5_000) });
        assert.equal((await request("DELETE", path, { userId: owner })).status, 204);
        await disconnected;
        assert.ok((await db.board.findUniqueOrThrow({ where: { id } })).deletedAt);
      },
    );

    for (const change of ["delete", "revoke", "downgrade"]) {
      await t.test(
        `rename waits for a concurrent ${change} and checks committed access`,
        async () => {
          const { owner, editor, id } = await fixture(db);
          const waiter = trackTransaction(db);
          let rename;
          await db.$transaction(async (tx) => {
            const blockerPid = await backendPid(tx);
            const where = { boardId_userId: { boardId: id, userId: editor } };
            if (change === "delete") {
              await tx.board.update({
                where: { id },
                data: { deletedAt: new Date(), deletedById: owner },
              });
            } else if (change === "revoke") {
              await tx.boardMember.delete({ where });
            } else {
              await tx.boardMember.update({ where, data: { role: "viewer" } });
            }
            rename = Promise.allSettled([
              service(waiter.client).rename(editor, id, { title: "Stale" }),
            ]);
            await waitForLock(db, blockerPid, waiter);
          });
          const [result] = await rename;
          assert.equal(result.status, "rejected");
          assert.equal(result.reason.code, change === "downgrade" ? forbidden.code : missing.code);
          assert.equal((await db.board.findUniqueOrThrow({ where: { id } })).title, "Initial");
        },
      );
    }
    for (const change of ["delete", "revoke"]) {
      await t.test(`${change} waits when rename has already checked access`, async () => {
        const { owner, editor, id } = await fixture(db);
        let competing;
        const waiter = trackTransaction(db);
        // Запускаем вторую операцию после проверки прав, до отправки UPDATE в PostgreSQL.
        const client = db.$extends({
          query: {
            board: {
              async update({ args, query }) {
                const operation =
                  change === "delete"
                    ? service(waiter.client).remove(owner, id)
                    : waiter.client.$transaction((tx) =>
                        tx.boardMember.delete({
                          where: { boardId_userId: { boardId: id, userId: editor } },
                        }),
                      );
                competing = Promise.allSettled([operation]);
                await waitForLock(db, blocker.pid, waiter);
                return query(args);
              },
            },
          },
        });
        const blocker = trackTransaction(client);
        const card = await service(blocker.client).rename(editor, id, { title: "First" });
        assert.equal(card.title, "First");
        const [result] = await competing;
        assert.equal(result.status, "fulfilled");
        assert.equal((await db.board.findUniqueOrThrow({ where: { id } })).title, "First");
        await assert.rejects(boards.getById(editor, id), missing);
      });
    }

    await t.test("lists pages with search, filters, sorting and a stable cursor", async () => {
      const { owner, editor, stranger } = await fixture(db);
      const older = new Date("2020-01-01T00:00:00.000Z");
      const newer = new Date("2024-06-01T00:00:00.000Z");
      const owned = await db.board.create({
        data: {
          ownerId: editor,
          title: "Alpha plan",
          createdAt: new Date("2023-01-01T00:00:00.000Z"),
          updatedAt: newer,
        },
      });
      const shared = await db.board.create({
        data: {
          ownerId: owner,
          title: "Beta shared",
          createdAt: new Date("2022-01-01T00:00:00.000Z"),
          updatedAt: older,
          members: { create: { userId: editor, role: "viewer" } },
        },
      });
      await db.board.create({
        data: { ownerId: owner, title: "Hidden", updatedAt: newer },
      });

      const first = await boards.list(editor, BoardListQuerySchema.parse({ limit: 1 }));
      assert.equal(first.items.length, 1);
      assert.equal(typeof first.nextCursor, "string");
      const second = await boards.list(
        editor,
        BoardListQuerySchema.parse({ limit: 1, cursor: first.nextCursor }),
      );
      assert.equal(second.items.length, 1);
      assert.notEqual(second.items[0].id, first.items[0].id);
      const rest = await boards.list(
        editor,
        BoardListQuerySchema.parse({ limit: 1, cursor: second.nextCursor ?? undefined }),
      );
      const ids = [...first.items, ...second.items, ...rest.items].map((card) => card.id);
      assert.equal(new Set(ids).size, ids.length);

      const search = await boards.list(editor, BoardListQuerySchema.parse({ q: "ALPHA" }));
      assert.deepEqual(
        search.items.map((card) => card.id),
        [owned.id],
      );
      const ownedOnly = await boards.list(editor, BoardListQuerySchema.parse({ scope: "owned" }));
      assert.deepEqual(
        ownedOnly.items.map((card) => card.id),
        [owned.id],
      );
      const sharedOnly = await boards.list(editor, BoardListQuerySchema.parse({ scope: "shared" }));
      assert.ok(sharedOnly.items.some((card) => card.id === shared.id));
      assert.equal(
        sharedOnly.items.some((card) => card.id === owned.id),
        false,
      );
      const viewers = await boards.list(editor, BoardListQuerySchema.parse({ role: "viewer" }));
      assert.ok(viewers.items.every((card) => card.role === "viewer"));
      const owners = await boards.list(editor, BoardListQuerySchema.parse({ role: "owner" }));
      assert.deepEqual(
        owners.items.map((card) => card.id),
        [owned.id],
      );
      const editors = await boards.list(editor, BoardListQuerySchema.parse({ role: "editor" }));
      assert.ok(editors.items.every((card) => card.role === "editor"));
      assert.equal(
        editors.items.some((card) => card.id === owned.id),
        false,
      );
      const incompatible = await boards.list(
        editor,
        BoardListQuerySchema.parse({ scope: "owned", role: "editor" }),
      );
      assert.deepEqual(incompatible, { items: [], nextCursor: null });
      const byTitle = await boards.list(
        editor,
        BoardListQuerySchema.parse({ sort: "title", order: "asc" }),
      );
      assert.deepEqual(
        byTitle.items.map((card) => card.title),
        ["Alpha plan", "Beta shared", "Initial"],
      );
      const byCreated = await boards.list(
        editor,
        BoardListQuerySchema.parse({ sort: "createdAt", order: "asc" }),
      );
      assert.deepEqual(
        byCreated.items.map((card) => card.title),
        ["Beta shared", "Alpha plan", "Initial"],
      );
      const dated = await boards.list(
        editor,
        BoardListQuerySchema.parse({
          updatedFrom: "2024-01-01T00:00:00.000Z",
          updatedTo: "2024-12-31T23:59:59.999Z",
        }),
      );
      assert.deepEqual(
        dated.items.map((card) => card.id),
        [owned.id],
      );
      assert.deepEqual(await boards.list(stranger, listQuery), { items: [], nextCursor: null });
      await assert.rejects(
        boards.list(editor, BoardListQuerySchema.parse({ cursor: first.nextCursor, q: "other" })),
      );
      await assert.rejects(boards.list(editor, BoardListQuerySchema.parse({ cursor: "%%%" })));
    });
  } finally {
    await db.$disconnect();
  }
});
