import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { io } from "socket.io-client";
import { PrismaClient } from "../../dist/generated/prisma/client.js";
import { createPrismaAdapter } from "../../dist/prisma/prisma.adapter.js";
import { startBoardsApp } from "../boards-app.mjs";
import {
  backendPid,
  fixture,
  holdingBoardLock,
  queueBehindLock,
  trackedApp,
  waitForLock,
} from "./board-fixtures.mjs";
import { startPostgres } from "./postgres.mjs";

const membersPath = (boardId) => `/api/v1/boards/${boardId}/members`;
const memberPath = (boardId, userId) => `${membersPath(boardId)}/${userId}`;
const element = {
  id: "shape",
  type: "rectangle",
  x: 0,
  y: 0,
  width: 20,
  height: 20,
  angle: 0,
  groupIds: [],
  version: 1,
  versionNonce: 0,
  isDeleted: false,
};

const patchRole = (request, board, userId, role, version, by = board.owner) =>
  request("PATCH", memberPath(board.id, userId), { userId: by, body: { role, version } });
const remove = (request, board, userId, by = board.owner) =>
  request("DELETE", memberPath(board.id, userId), { userId: by });

async function connect(t, { app, jwt }, userId) {
  const socket = io(await app.getUrl(), {
    path: "/board-sync",
    transports: ["websocket"],
    auth: { accessToken: jwt.sign({ sub: userId }) },
    autoConnect: false,
    reconnection: false,
  });
  t.after(() => socket.disconnect());
  const connected = once(socket, "connect", { signal: AbortSignal.timeout(5_000) });
  socket.connect();
  await connected;
  return socket;
}

const join = (socket, boardId) => socket.timeout(5_000).emitWithAck("board.join", { boardId });
const patch = (socket) =>
  socket
    .timeout(5_000)
    .emitWithAck("patch", { changes: [{ element, baseRevision: null }], files: {} });
const disconnected = (socket) => once(socket, "disconnect", { signal: AbortSignal.timeout(5_000) });

test("board members on PostgreSQL", async (t) => {
  const url = await startPostgres(t);
  const db = new PrismaClient({ adapter: createPrismaAdapter(url) });
  const server = await startBoardsApp(t, db);
  const { request } = server;

  const roleOf = async (board, userId) =>
    (await db.boardMember.findUnique({ where: { boardId_userId: { boardId: board.id, userId } } }))
      ?.role ?? null;
  const versionOf = async (board, userId) =>
    (await db.boardMember.findUnique({ where: { boardId_userId: { boardId: board.id, userId } } }))
      ?.version ?? randomUUID();
  // Команда по свежему списку участников: с актуальной версией.
  const setRole = async (request, board, userId, role, by = board.owner) =>
    patchRole(request, board, userId, role, await versionOf(board, userId), by);
  async function seedInvite(board, role) {
    const token = randomBytes(32).toString("base64url");
    await db.boardInvite.create({
      data: {
        boardId: board.id,
        createdById: board.owner,
        tokenHash: createHash("sha256").update(token).digest("hex"),
        role,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    return token;
  }

  try {
    await t.test("every member sees the owner first, then members by join time", async () => {
      const board = await fixture(db);
      await db.user.update({ where: { id: board.viewer }, data: { avatarUrl: "/v.png" } });
      for (const [userId, createdAt] of [
        [board.viewer, "2026-01-01T00:00:00.000Z"],
        [board.editor, "2026-01-02T00:00:00.000Z"],
      ]) {
        await db.boardMember.update({
          where: { boardId_userId: { boardId: board.id, userId } },
          data: { createdAt: new Date(createdAt) },
        });
      }
      const member = async (userId, name, avatarUrl, role) => ({
        userId,
        name,
        avatarUrl,
        role,
        version: await versionOf(board, userId),
      });
      const expected = [
        { userId: board.owner, name: "owner", avatarUrl: null, role: "owner", version: null },
        await member(board.viewer, "viewer", "/v.png", "viewer"),
        await member(board.editor, "editor", null, "editor"),
      ];
      for (const userId of [board.owner, board.editor, board.viewer]) {
        const response = await request("GET", membersPath(board.id), { userId });
        assert.equal(response.status, 200);
        assert.deepEqual(response.body, expected);
      }
    });

    await t.test("strangers and deleted boards get BOARD_NOT_FOUND", async () => {
      const board = await fixture(db);
      const check = async (userId, boardId) => {
        const response = await request("GET", membersPath(boardId), { userId });
        assert.equal(response.status, 404);
        assert.equal(response.body.error, "BOARD_NOT_FOUND");
      };
      await check(board.stranger, board.id);
      await check(board.owner, randomUUID());
      await db.board.update({ where: { id: board.id }, data: { deletedAt: new Date() } });
      await check(board.owner, board.id);
      for (const response of [
        await setRole(request, board, board.editor, "viewer"),
        await remove(request, board, board.editor),
      ]) {
        assert.equal(response.status, 404);
        assert.equal(response.body.error, "BOARD_NOT_FOUND");
      }
      assert.equal(await roleOf(board, board.editor), "editor");
    });

    await t.test("the owner changes roles and removes members", async () => {
      const board = await fixture(db);
      const before = await db.board.findUniqueOrThrow({ where: { id: board.id } });
      const changed = await setRole(request, board, board.editor, "viewer");
      assert.equal(changed.status, 200);
      assert.deepEqual(changed.body, {
        userId: board.editor,
        name: "editor",
        avatarUrl: null,
        role: "viewer",
        version: await versionOf(board, board.editor),
      });
      assert.equal(await roleOf(board, board.editor), "viewer");
      assert.equal((await remove(request, board, board.editor)).status, 204);
      assert.equal(await roleOf(board, board.editor), null);
      for (const response of [
        await remove(request, board, board.editor),
        await setRole(request, board, board.editor, "viewer"),
        await setRole(request, board, board.stranger, "viewer"),
      ]) {
        assert.equal(response.status, 404);
        assert.equal(response.body.error, "MEMBER_NOT_FOUND");
      }
      assert.equal(await roleOf(board, board.stranger), null);
      assert.deepEqual(await db.board.findUniqueOrThrow({ where: { id: board.id } }), before);
    });

    await t.test("a repeated command cannot undo a later demotion", async () => {
      const board = await fixture(db);
      const version = await versionOf(board, board.viewer);
      const promote = () => patchRole(request, board, board.viewer, "editor", version);
      // Ответ на первый запрос клиент не получил, владелец тем временем понизил участника.
      assert.equal((await promote()).status, 200);
      assert.equal((await setRole(request, board, board.viewer, "viewer")).status, 200);

      const retry = await promote();
      assert.equal(retry.status, 409);
      assert.equal(retry.body.error, "MEMBER_CONFLICT");
      assert.equal(await roleOf(board, board.viewer), "viewer");
      assert.equal((await setRole(request, board, board.viewer, "editor")).status, 200);
    });

    await t.test("a repeated command that changes nothing succeeds", async () => {
      const board = await fixture(db);
      const version = await versionOf(board, board.viewer);
      const first = await patchRole(request, board, board.viewer, "editor", version);
      const retry = await patchRole(request, board, board.viewer, "editor", version);
      assert.deepEqual([first.status, retry.status], [200, 200]);
      assert.deepEqual(retry.body, first.body);
    });

    await t.test("a command from before removal does not apply after rejoining", async () => {
      const board = await fixture(db);
      const version = await versionOf(board, board.editor);
      const token = await seedInvite(board, "viewer");
      assert.equal((await remove(request, board, board.editor)).status, 204);
      const accepted = await request("POST", "/api/v1/invites/accept", {
        userId: board.editor,
        body: { token },
      });
      assert.equal(accepted.status, 200);

      const stale = await patchRole(request, board, board.editor, "editor", version);
      assert.equal(stale.status, 409);
      assert.equal(await roleOf(board, board.editor), "viewer");
    });

    await t.test("only the owner manages members and the owner cannot be changed", async () => {
      const board = await fixture(db);
      for (const [by, target, status, code] of [
        [board.editor, board.viewer, 403, "BOARD_FORBIDDEN"],
        [board.viewer, board.editor, 403, "BOARD_FORBIDDEN"],
        [board.viewer, board.viewer, 403, "BOARD_FORBIDDEN"],
        [board.stranger, board.editor, 404, "BOARD_NOT_FOUND"],
        [board.owner, board.owner, 403, "BOARD_FORBIDDEN"],
        [board.editor, board.owner, 403, "BOARD_FORBIDDEN"],
      ]) {
        for (const response of [
          await setRole(request, board, target, "editor", by),
          await remove(request, board, target, by),
        ]) {
          assert.equal(response.status, status);
          assert.equal(response.body.error, code);
        }
      }
      assert.equal(await roleOf(board, board.editor), "editor");
      assert.equal(await roleOf(board, board.viewer), "viewer");
    });

    await t.test("demotion disconnects only that member and takes away editing", async (t) => {
      const board = await fixture(db);
      const tabs = [];
      for (let tab = 0; tab < 2; tab++) tabs.push(await connect(t, server, board.editor));
      const bystander = await connect(t, server, board.viewer);
      for (const socket of [...tabs, bystander]) {
        assert.equal((await join(socket, board.id)).ok, true);
      }
      assert.equal((await patch(tabs[0])).ok, true);

      const closed = Promise.all(tabs.map(disconnected));
      assert.equal((await setRole(request, board, board.editor, "viewer")).status, 200);
      await closed;
      assert.equal(bystander.connected, true);

      const again = await connect(t, server, board.editor);
      assert.equal((await join(again, board.id)).role, "viewer");
      assert.deepEqual(await patch(again), { ok: false, reason: "forbidden" });
      const rename = await request("PATCH", `/api/v1/boards/${board.id}`, {
        userId: board.editor,
        body: { title: "Denied" },
      });
      assert.equal(rename.status, 403);
    });

    await t.test("a removed member is disconnected and cannot come back", async (t) => {
      const board = await fixture(db);
      const socket = await connect(t, server, board.editor);
      assert.equal((await join(socket, board.id)).ok, true);
      const closed = disconnected(socket);
      assert.equal((await remove(request, board, board.editor)).status, 204);
      await closed;
      const again = await connect(t, server, board.editor);
      assert.deepEqual(await join(again, board.id), { ok: false, reason: "not-found" });
    });

    await t.test("setting the current role keeps the connection", async (t) => {
      const board = await fixture(db);
      const socket = await connect(t, server, board.editor);
      assert.equal((await join(socket, board.id)).ok, true);
      assert.equal((await setRole(request, board, board.editor, "editor")).status, 200);
      await delay(100);
      assert.equal(socket.connected, true);
      assert.equal((await patch(socket)).ok, true);
    });

    // Две операции встают в очередь за замком доски в заданном порядке.
    async function inOrder(t, board, first, second) {
      const a = await trackedApp(t, db);
      const b = await trackedApp(t, db);
      const results = await holdingBoardLock(db, board.id, (pid) =>
        queueBehindLock(
          db,
          pid,
          { waiter: a.waiter, start: () => first(a.request) },
          { waiter: b.waiter, start: () => second(b.request) },
        ),
      );
      return Promise.all(results);
    }
    const change = (board, role) => (request) => setRole(request, board, board.editor, role);
    const kick = (board) => (request) => remove(request, board, board.editor);
    const accept = (board, token) => (request) =>
      request("POST", "/api/v1/invites/accept", { userId: board.editor, body: { token } });
    const statuses = (responses) => responses.map((response) => response.status);

    await t.test("the second of two role changes from one version conflicts", async (t) => {
      const board = await fixture(db);
      const responses = await inOrder(t, board, change(board, "viewer"), change(board, "editor"));
      assert.deepEqual(statuses(responses), [200, 409]);
      assert.equal(await roleOf(board, board.editor), "viewer");
    });

    await t.test("a role change queued after removal does not restore the member", async (t) => {
      const board = await fixture(db);
      const responses = await inOrder(t, board, kick(board), change(board, "viewer"));
      assert.deepEqual(statuses(responses), [204, 404]);
      assert.equal(responses[1].body.error, "MEMBER_NOT_FOUND");
      assert.equal(await roleOf(board, board.editor), null);
    });

    await t.test("removal queued after a role change removes the member", async (t) => {
      const board = await fixture(db);
      const responses = await inOrder(t, board, change(board, "viewer"), kick(board));
      assert.deepEqual(statuses(responses), [200, 204]);
      assert.equal(await roleOf(board, board.editor), null);
    });

    await t.test("accept queued after removal joins again with the link role", async (t) => {
      const board = await fixture(db);
      const token = await seedInvite(board, "viewer");
      const responses = await inOrder(t, board, kick(board), accept(board, token));
      assert.deepEqual(statuses(responses), [204, 200]);
      assert.equal(await roleOf(board, board.editor), "viewer");
    });

    await t.test("removal queued after accept removes the member", async (t) => {
      const board = await fixture(db);
      const token = await seedInvite(board, "viewer");
      const responses = await inOrder(t, board, accept(board, token), kick(board));
      assert.deepEqual(statuses(responses), [200, 204]);
      assert.equal(await roleOf(board, board.editor), null);
    });

    for (const order of ["role change first", "accept first"]) {
      await t.test(`accept never overrides a new role: ${order}`, async (t) => {
        const board = await fixture(db);
        const token = await seedInvite(board, "editor");
        const operations = [change(board, "viewer"), accept(board, token)];
        if (order === "accept first") operations.reverse();
        const responses = await inOrder(t, board, ...operations);
        assert.deepEqual(statuses(responses), [200, 200]);
        assert.equal(await roleOf(board, board.editor), "viewer");
      });
    }

    for (const [name, operation, status] of [
      ["role change", change, 200],
      ["removal", kick, 204],
    ]) {
      await t.test(`board.join during a ${name} gets busy`, async (t) => {
        const board = await fixture(db);
        const app = await trackedApp(t, db);
        const socket = await connect(t, app, board.editor);
        let pending;
        await db.$transaction(
          async (tx) => {
            // Замок строки участника останавливает операцию уже после beginChange.
            await tx.$queryRaw`
              SELECT role FROM board_members
              WHERE "boardId" = ${board.id} AND "userId" = ${board.editor}
              FOR SHARE
            `;
            pending = operation(board, "viewer")(app.request);
            pending.catch(() => {});
            await waitForLock(db, await backendPid(tx), app.waiter);
            assert.deepEqual(await join(socket, board.id), { ok: false, reason: "busy" });
          },
          { timeout: 10000 },
        );
        assert.equal((await pending).status, status);
      });
    }

    await t.test("a board lock held too long returns BOARD_BUSY and changes nothing", async () => {
      const board = await fixture(db);
      for (const attempt of [change(board, "viewer"), kick(board)]) {
        const response = await holdingBoardLock(db, board.id, () => attempt(request));
        assert.equal(response.status, 503);
      }
      assert.equal(await roleOf(board, board.editor), "editor");
    });
  } finally {
    await db.$disconnect();
  }
});
