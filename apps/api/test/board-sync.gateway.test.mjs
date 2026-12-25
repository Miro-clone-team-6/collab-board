import "reflect-metadata";
import assert from "node:assert/strict";
import { EventEmitter, on, once } from "node:events";
import { test } from "node:test";
import { JwtService } from "@nestjs/jwt";
import { Test } from "@nestjs/testing";
import {
  BOARD_SYNC_MAX_MESSAGE_BYTES,
  BoardJoinAckSchema,
  BoardLeaveAckSchema,
  BoardPatchAckSchema,
  BoardSyncConnectErrorSchema,
} from "@packages/contracts";
import { Socket } from "socket.io";
import { io } from "socket.io-client";
import { AppModule } from "../dist/app.module.js";
import { authConfig, readAuthConfig } from "../dist/config/auth.config.js";
import { httpConfig, readHttpConfig } from "../dist/config/http.config.js";
import { configureApp } from "../dist/configure-app.js";
import { BoardSyncGateway } from "../dist/modules/boards/board-sync.gateway.js";
import { BoardSyncService, MAX_BOARDS } from "../dist/modules/boards/board-sync.service.js";
import { PrismaService } from "../dist/prisma/prisma.service.js";
import { EMAIL, OTHER_SECRET, TEST_SECRET, USER_ID } from "./auth-app.mjs";

const file = {
  id: "image-file",
  mimeType: "image/png",
  dataURL:
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==",
  created: 0,
};
const fileWithMetadata = { ...file, lastRetrieved: 1000, version: 2 };
const rectangleFields = {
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
const element = {
  ...rectangleFields,
  id: "image-element",
  type: "image",
  fileId: file.id,
  scale: [1, 1],
};
const updatedElement = { ...element, x: 100 };

const timeout = 5_000;
const emptySnapshot = { elements: [], files: {} };
const testAuthConfig = readAuthConfig({ JWT_ACCESS_SECRET: TEST_SECRET });
const user = {
  id: USER_ID,
  email: EMAIL,
  name: "Аня",
  avatarUrl: null,
  createdAt: new Date("2026-12-02T10:00:00.000Z"),
};

async function listen(port = 0, http = readHttpConfig({ NODE_ENV: "test" })) {
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(authConfig.KEY)
    .useValue(testAuthConfig)
    .overrideProvider(httpConfig.KEY)
    .useValue(http)
    .overrideProvider(PrismaService)
    .useValue({
      $queryRaw: async () => [{ "?column?": 1 }],
      user: { findUnique: async ({ where }) => (where.id === USER_ID ? user : null) },
    })
    .compile();
  const app = module.createNestApplication({ logger: false });
  configureApp(app);
  await app.listen(port, "127.0.0.1");
  return app;
}

async function startRoom(t, http) {
  let app = await listen(0, http);
  const url = await app.getUrl();
  const jwt = app.get(JwtService);
  const prisma = app.get(PrismaService);
  const accessToken = jwt.sign({ sub: USER_ID });
  const { port } = new URL(url);
  const sockets = [];
  t.after(async () => {
    for (const socket of sockets) socket.disconnect();
    await app?.close();
  });

  function openSocket(options) {
    const socket = io(url, {
      autoConnect: false,
      forceNew: true,
      path: "/board-sync",
      transports: ["websocket"],
      reconnectionDelay: 50,
      auth: { accessToken },
      ...options,
    });
    sockets.push(socket);
    return socket;
  }

  async function connect(boardId = "default", extraHeaders) {
    const socket = openSocket({ extraHeaders });
    const connected = once(socket, "connect", { signal: AbortSignal.timeout(timeout) });
    const patches = on(socket, "patch", { signal: AbortSignal.timeout(timeout) });
    socket.connect();

    async function join(boardId) {
      const ack = await socket.timeout(timeout).emitWithAck("board.join", { boardId });
      assert.deepEqual(BoardJoinAckSchema.parse(ack), ack);
      return ack;
    }

    async function receive() {
      const { value } = await patches.next();
      return value[0];
    }

    await connected;
    const joined = boardId === null ? undefined : await join(boardId);
    if (joined) {
      assert.equal(joined.ok, true);
      assert.equal(joined.boardId, boardId);
    }
    return {
      socket,
      snapshot: joined?.snapshot,
      join,
      async leave(boardId) {
        const ack = await socket.timeout(timeout).emitWithAck("board.leave", { boardId });
        assert.deepEqual(BoardLeaveAckSchema.parse(ack), ack);
        return ack;
      },
      receive,
      async patch(element, baseRevision, files) {
        const ack = await socket
          .timeout(timeout)
          .emitWithAck("patch", { changes: [{ element, baseRevision }], files });
        assert.deepEqual(BoardPatchAckSchema.parse(ack), ack);
        return ack;
      },
    };
  }

  async function restart() {
    await app.close();
    app = undefined;
    app = await listen(Number(port), http);
  }

  return {
    accessToken,
    connect,
    jwt,
    openSocket,
    prisma,
    restart,
    url,
    service: app.get(BoardSyncService),
  };
}

test("the API serves HTTP and accepts board patches on the same port", async (t) => {
  const { connect, url } = await startRoom(t);
  const sender = await connect();
  const peer = await connect();
  const health = await fetch(new URL("/api/v1/health", url));
  assert.equal(health.status, 200);
  const { status, database } = await health.json();
  assert.equal(status, "ok");
  assert.equal(database, "connected");

  const rectangle = { ...rectangleFields, id: "rectangle" };
  const data = { elements: [{ element: rectangle, revision: 1 }], files: {} };

  assert.deepEqual(await sender.patch(rectangle, null, {}), { ok: true, data });
  assert.deepEqual(await peer.receive(), data);
  const moved = { elements: [{ element: { ...rectangle, x: 200 }, revision: 2 }], files: {} };
  assert.deepEqual(await peer.patch(moved.elements[0].element, 1, {}), { ok: true, data: moved });
  assert.deepEqual(await sender.receive(), moved);
});

test("REST and Socket.IO accept the same access token", async (t) => {
  const connected = t.mock.method(BoardSyncGateway.prototype, "handleConnection");
  const { accessToken, connect, jwt, url } = await startRoom(t);
  const me = await fetch(new URL("/api/v1/auth/me", url));
  assert.equal(me.status, 401);

  const authenticated = await fetch(new URL("/api/v1/auth/me", url), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  assert.equal(authenticated.status, 200);
  assert.equal((await authenticated.json()).id, USER_ID);

  const expiredToken = jwt.sign({ sub: USER_ID }, { expiresIn: -1 });
  const expired = await fetch(new URL("/api/v1/auth/me", url), {
    headers: { Authorization: `Bearer ${expiredToken}` },
  });
  assert.equal(expired.status, 401);

  await connect(null);
  assert.equal(connected.mock.callCount(), 1);
  assert.deepEqual(connected.mock.calls[0].arguments[0].data, {
    userId: USER_ID,
    expiresAt: jwt.decode(accessToken).exp * 1000,
  });
});

async function expectConnectionError(socket, code) {
  const error = once(socket, "connect_error", { signal: AbortSignal.timeout(timeout) });
  socket.connect();
  const [result] = await error;
  assert.equal(result.message, code);
  assert.deepEqual(result.data, BoardSyncConnectErrorSchema.parse({ code }));
  assert.equal(socket.connected, false);
}

test("Socket.IO rejects invalid credentials before the gateway handles a connection", async (t) => {
  const connected = t.mock.method(BoardSyncGateway.prototype, "handleConnection");
  const { jwt, openSocket } = await startRoom(t);
  const signerWithoutExpiry = new JwtService({ secret: TEST_SECRET });
  const cases = [
    ["missing token", {}, "unauthorized"],
    ["non-string token", { accessToken: 42 }, "unauthorized"],
    ["malformed token", { accessToken: "not-a-token" }, "unauthorized"],
    [
      "other signature",
      { accessToken: jwt.sign({ sub: USER_ID }, { secret: OTHER_SECRET }) },
      "unauthorized",
    ],
    ["expired token", { accessToken: jwt.sign({ sub: USER_ID }, { expiresIn: -1 }) }, "expired"],
    ["missing subject", { accessToken: jwt.sign({}) }, "unauthorized"],
    ["missing expiry", { accessToken: signerWithoutExpiry.sign({ sub: USER_ID }) }, "unauthorized"],
    ["missing user", { accessToken: jwt.sign({ sub: "missing-user" }) }, "unauthorized"],
  ];
  for (const [description, auth, code] of cases) {
    await t.test(description, async () => {
      await expectConnectionError(openSocket({ auth, reconnection: false }), code);
    });
  }
  assert.equal(connected.mock.callCount(), 0);
});

test("Socket.IO rejects a user lookup failure without exposing the database error", async (t) => {
  const { openSocket, prisma } = await startRoom(t);
  t.mock.method(prisma.user, "findUnique", async () => {
    throw new Error("private database details");
  });
  await expectConnectionError(openSocket({ reconnection: false }), "internal");
});

test("BoardSyncGateway accepts a linked move atomically and rejects the competing stale move", async (t) => {
  const { connect } = await startRoom(t);
  const sender = await connect();
  const peer = await connect();
  const sticker = {
    ...rectangleFields,
    id: "sticker",
    type: "rectangle",
    isDeleted: false,
    boundElements: [{ id: "label", type: "text" }],
  };
  const label = {
    ...rectangleFields,
    id: "label",
    type: "text",
    containerId: sticker.id,
    text: "Уточнение",
    fontSize: 20,
    fontFamily: 5,
    lineHeight: 1.25,
  };
  const created = [sticker, label];
  const firstMove = created.map((element) => ({ ...element, x: 100 }));
  const secondMove = created.map((element) => ({ ...element, x: 200 }));
  const entries = (elements, revision) => elements.map((element) => ({ element, revision }));
  const data = (elements, revision) => ({ elements: entries(elements, revision), files: {} });
  const patch = (client, elements, baseRevision) =>
    client.socket.timeout(timeout).emitWithAck("patch", {
      changes: elements.map((element) => ({ element, baseRevision })),
      files: {},
    });

  assert.deepEqual(await patch(sender, created, null), { ok: true, data: data(created, 1) });
  assert.deepEqual(await peer.receive(), data(created, 1));

  const [first, second] = await Promise.all([
    patch(sender, firstMove, 1),
    patch(peer, secondMove, 1),
  ]);
  const [accepted, conflict, moved, winner, loser] = first.ok
    ? [first, second, firstMove, sender, peer]
    : [second, first, secondMove, peer, sender];
  assert.deepEqual(accepted, { ok: true, data: data(moved, 2) });
  assert.deepEqual(conflict, { ok: false, reason: "conflict", elements: entries(moved, 2) });
  assert.deepEqual(await loser.receive(), data(moved, 2));

  const deleted = moved.map((element) => ({ ...element, isDeleted: true }));
  const partial = await loser.socket.timeout(timeout).emitWithAck("patch", {
    changes: [
      { element: deleted[0], baseRevision: 2 },
      { element: deleted[1], baseRevision: 1 },
    ],
    files: {},
  });
  assert.deepEqual(partial, { ok: false, reason: "conflict", elements: entries(moved, 2) });
  assert.deepEqual((await connect()).snapshot, data(moved, 2));

  assert.deepEqual(await patch(loser, deleted, 2), { ok: true, data: data(deleted, 3) });
  // The sender of the winning move gets the deletion as its next broadcast.
  assert.deepEqual(await winner.receive(), data(deleted, 3));
  assert.deepEqual((await connect()).snapshot, data(deleted, 3));
});

test("BoardSyncGateway sends a new snapshot when Socket.IO reconnects after restart", async (t) => {
  const { connect, restart } = await startRoom(t);
  const sender = await connect("restart-board");
  assert.equal((await sender.patch(element, null, {})).ok, true);

  const originalId = sender.socket.id;
  const reconnected = once(sender.socket, "connect", { signal: AbortSignal.timeout(timeout) });
  await restart();
  await reconnected;

  assert.deepEqual(await sender.join("restart-board"), {
    ok: true,
    boardId: "restart-board",
    snapshot: emptySnapshot,
  });
  assert.notEqual(sender.socket.id, originalId);
  assert.deepEqual(await sender.patch(updatedElement, null, {}), {
    ok: true,
    data: { elements: [{ element: updatedElement, revision: 1 }], files: {} },
  });
});

test("boards isolate broadcasts, element IDs, files and revisions", async (t) => {
  const { connect } = await startRoom(t);
  const first = await connect("first");
  const second = await connect("second");
  const secondPeer = await connect("second");
  const firstFiles = { [file.id]: file };
  const secondFiles = { [file.id]: fileWithMetadata };

  assert.equal((await first.patch(element, null, firstFiles)).ok, true);
  assert.equal((await first.patch(updatedElement, 1, {})).ok, true);
  assert.deepEqual(second.snapshot, emptySnapshot);

  const expected = { elements: [{ element, revision: 1 }], files: secondFiles };
  // A boardId in patch cannot change the destination selected by board.join.
  const result = await second.socket.timeout(timeout).emitWithAck("patch", {
    boardId: "first",
    changes: [{ element, baseRevision: null }],
    files: secondFiles,
  });
  assert.deepEqual(result, { ok: true, data: expected });
  assert.deepEqual(await secondPeer.receive(), expected);
  const firstPeer = await connect("first");
  const latest = { ...updatedElement, x: 300 };
  const firstPatch = { elements: [{ element: latest, revision: 3 }], files: {} };
  assert.deepEqual(await firstPeer.patch(latest, 2, {}), { ok: true, data: firstPatch });
  assert.deepEqual(await first.receive(), firstPatch);

  assert.deepEqual((await connect("first")).snapshot, { ...firstPatch, files: firstFiles });
  assert.deepEqual((await connect("second")).snapshot, expected);
});

test("a socket can only patch its joined board and stops receiving updates after switching or leaving", async (t) => {
  const { connect } = await startRoom(t);
  const client = await connect(null);
  const first = await connect("first");
  const second = await connect("second");
  const rejected = { ok: false, reason: "not-joined" };
  assert.deepEqual(await client.patch(element, null, {}), rejected);

  const patchFirst = await first.patch(element, null, {});
  assert.deepEqual(await client.join("first"), {
    ok: true,
    boardId: "first",
    snapshot: patchFirst.data,
  });
  assert.deepEqual(await client.join("second"), {
    ok: true,
    boardId: "second",
    snapshot: emptySnapshot,
  });
  assert.deepEqual(await client.leave("first"), { ok: false });
  assert.equal((await first.patch(updatedElement, 1, {})).ok, true);

  const patchSecond = await second.patch(element, null, {});
  assert.equal(patchSecond.ok, true);
  assert.deepEqual(await client.receive(), patchSecond.data);
  assert.deepEqual(await client.leave("second"), { ok: true });
  assert.deepEqual(await client.patch(updatedElement, 1, {}), rejected);
  assert.equal((await second.patch(updatedElement, 1, {})).ok, true);

  const third = await connect("third");
  await client.join("third");
  const patchThird = await third.patch({ ...element, id: "third-element" }, null, {});
  assert.deepEqual(await client.receive(), patchThird.data);
});

test("rejoining after the last socket reconnects restores its board and revision", async (t) => {
  const { connect } = await startRoom(t);
  const client = await connect("retained");
  const { socket } = client;
  const files = { [file.id]: file };
  const originalId = socket.id;
  assert.equal((await client.patch(element, null, files)).ok, true);

  const reconnected = once(socket, "connect", { signal: AbortSignal.timeout(timeout) });
  socket.io.engine.close();
  await reconnected;
  assert.notEqual(socket.id, originalId);
  assert.deepEqual(await client.patch(updatedElement, 1, {}), { ok: false, reason: "not-joined" });
  assert.deepEqual(await client.join("retained"), {
    ok: true,
    boardId: "retained",
    snapshot: { elements: [{ element, revision: 1 }], files },
  });
  assert.deepEqual(await client.patch(updatedElement, 1, {}), {
    ok: true,
    data: { elements: [{ element: updatedElement, revision: 2 }], files: {} },
  });
});

test("invalid board IDs are rejected without changing membership", async (t) => {
  const { connect } = await startRoom(t);
  const client = await connect("valid-Board_1");
  for (const boardId of [
    undefined,
    null,
    123,
    "",
    " ",
    "board:other",
    "x/y",
    "x\n",
    "a".repeat(65),
  ]) {
    const other = await connect(null);
    assert.deepEqual(await other.join(boardId), { ok: false, reason: "invalid" });
    assert.deepEqual(await client.leave(boardId), { ok: false });
  }
  assert.equal((await client.patch(element, null, {})).ok, true);
  assert.equal((await connect("valid-Board_1")).snapshot.elements.length, 1);
});

for (const [name, validFile] of [
  ["with required fields", file],
  ["with lastRetrieved and version", fileWithMetadata],
  [
    "with the binary MIME type",
    {
      ...file,
      mimeType: "application/octet-stream",
      dataURL: "data:application/octet-stream;base64,AAAA",
    },
  ],
  [
    "above the default Socket.IO message limit",
    {
      ...file,
      mimeType: "application/octet-stream",
      dataURL: `data:application/octet-stream;base64,${"AAAA".repeat(275_000)}`,
    },
  ],
]) {
  test(`BoardSyncGateway broadcasts and stores a valid file ${name}`, async (t) => {
    const { connect } = await startRoom(t);
    const sender = await connect();
    const peer = await connect();
    const files = { [file.id]: validFile };
    const data = { elements: [{ element, revision: 1 }], files };

    assert.deepEqual(await sender.patch(element, null, files), { ok: true, data });
    assert.deepEqual(await peer.receive(), data);
    const newcomer = await connect();
    assert.deepEqual(newcomer.snapshot, data);
  });
}

for (const [name, invalidFile] of [
  ["a null file", null],
  ["a file whose id differs from its key", { ...file, id: "different-id" }],
  ["a file without id", { ...file, id: undefined }],
  ["a file without mimeType", { ...file, mimeType: undefined }],
  ["a file without dataURL", { ...file, dataURL: undefined }],
  ["a file without created", { ...file, created: undefined }],
  ["a file with an unsupported MIME type", { ...file, mimeType: "text/plain" }],
  ["a file with an invalid lastRetrieved", { ...file, lastRetrieved: "1000" }],
  ["a file with an invalid version", { ...file, version: "2" }],
]) {
  test(`BoardSyncGateway rejects ${name} without changing the room`, async (t) => {
    const { connect } = await startRoom(t);
    const sender = await connect();
    const peer = await connect();
    const files = { [file.id]: fileWithMetadata };
    const data = { elements: [{ element, revision: 1 }], files };

    assert.deepEqual(await sender.patch(element, null, files), { ok: true, data });
    assert.deepEqual(await peer.receive(), data);

    const pendingFile = { ...file, id: "pending-file" };
    assert.deepEqual(
      await sender.patch(updatedElement, 1, {
        [pendingFile.id]: pendingFile,
        [file.id]: invalidFile,
      }),
      { ok: false, reason: "invalid" },
    );

    const newcomer = await connect();
    assert.deepEqual(newcomer.snapshot, data);

    // The peer must receive this patch next, with no messages from the rejected patch.
    const nextData = { elements: [{ element: updatedElement, revision: 2 }], files: {} };
    assert.deepEqual(await sender.patch(updatedElement, 1, {}), { ok: true, data: nextData });
    assert.deepEqual(await peer.receive(), nextData);
  });
}

test("production WebSocket Upgrade uses configured public origins and keeps Origin-less Node clients", async (t) => {
  const origin = "https://boards.example";
  const http = readHttpConfig({ NODE_ENV: "production", ALLOWED_ORIGINS: origin });
  const { connect, openSocket } = await startRoom(t, http);
  assert.deepEqual((await connect("allowed", { Origin: origin })).snapshot, emptySnapshot);
  assert.deepEqual((await connect("node")).snapshot, emptySnapshot);

  for (const extraHeaders of [
    { Origin: "https://untrusted.example" },
    { Origin: "null" },
    { "Sec-Fetch-Site": "cross-site" },
  ]) {
    const socket = openSocket({ reconnection: false, extraHeaders });
    try {
      const outcome = new Promise((resolve) => {
        socket.once("connect_error", resolve);
        socket.once("connect", () => resolve(null));
      });
      socket.connect();
      assert.ok(await outcome, "Engine.IO accepted a forbidden Upgrade");
    } finally {
      socket.disconnect();
    }
  }
});

test("empty, file-only, duplicate and modified-file patches preserve revisions and broadcasts", async (t) => {
  const { connect } = await startRoom(t);
  const sender = await connect();
  const peer = await connect();
  const send = (changes, files) =>
    sender.socket.timeout(timeout).emitWithAck("patch", { changes, files });

  assert.deepEqual(await send([], {}), { ok: false, reason: "invalid" });
  const files = { [file.id]: file };
  const uploaded = { elements: [], files };
  assert.deepEqual(await send([], files), { ok: true, data: uploaded });
  assert.deepEqual(await peer.receive(), uploaded);
  assert.deepEqual(await send([], { [file.id]: fileWithMetadata }), { ok: true, data: uploaded });

  const modified = { ...file, dataURL: "data:image/png;base64,AAAA" };
  assert.deepEqual(await send([{ element, baseRevision: null }], { [file.id]: modified }), {
    ok: false,
    reason: "file-conflict",
    files,
  });
  assert.deepEqual((await connect()).snapshot, uploaded);

  const firstPatch = { elements: [{ element, revision: 1 }], files: {} };
  assert.deepEqual(await sender.patch(element, null, {}), { ok: true, data: firstPatch });
  assert.deepEqual(await peer.receive(), firstPatch);
  assert.deepEqual(await sender.patch(element, 1, {}), { ok: true, data: firstPatch });

  const moved = { elements: [{ element: updatedElement, revision: 2 }], files: {} };
  assert.deepEqual(await sender.patch(updatedElement, 1, {}), { ok: true, data: moved });
  assert.deepEqual(await peer.receive(), moved);
});

test("Engine.IO disconnects on an oversized message without updating the board", async (t) => {
  const { connect } = await startRoom(t);
  const { socket } = await connect();
  socket.io.reconnection(false);
  const disconnected = once(socket, "disconnect", { signal: AbortSignal.timeout(timeout) });
  socket.emit("patch", {
    changes: [
      {
        element: { ...element, text: "x".repeat(BOARD_SYNC_MAX_MESSAGE_BYTES) },
        baseRevision: null,
      },
    ],
    files: {},
  });
  await disconnected;
  assert.deepEqual((await connect()).snapshot, emptySnapshot);
});

test("join, leave and patch return failure ACKs when the server throws", async (t) => {
  const { connect, service } = await startRoom(t);
  const client = await connect("original");
  const snapshot = t.mock.method(service, "getSnapshot", () => {
    throw new Error("snapshot");
  });
  assert.deepEqual(await client.join("failed-room"), { ok: false, reason: "internal" });
  snapshot.mock.restore();
  assert.deepEqual(await client.patch(element, null, {}), { ok: false, reason: "not-joined" });

  const peer = await connect("failed-room");
  assert.deepEqual(await client.join("original"), {
    ok: true,
    boardId: "original",
    snapshot: emptySnapshot,
  });
  const leave = t.mock.method(Socket.prototype, "leave", () => {
    throw new Error("leave");
  });
  assert.deepEqual(await client.leave("original"), { ok: false });
  leave.mock.restore();

  const apply = t.mock.method(service, "applyPatch", () => {
    throw new Error("apply");
  });
  assert.deepEqual(await client.patch(element, null, {}), { ok: false, reason: "internal" });
  apply.mock.restore();
  assert.deepEqual(await client.leave("original"), { ok: true });
  assert.deepEqual(await client.join("failed-room"), {
    ok: true,
    boardId: "failed-room",
    snapshot: emptySnapshot,
  });
  assert.equal((await peer.patch(element, null, {})).ok, true);
  assert.deepEqual(await client.receive(), { elements: [{ element, revision: 1 }], files: {} });
});

test("join refuses capacity before leaving the current room", async (t) => {
  const { connect, service } = await startRoom(t);
  const client = await connect("current");
  const peer = await connect("current");
  for (let i = 1; i < MAX_BOARDS; i++) assert.equal(service.retainBoard(`other-${i}`), true);

  assert.deepEqual(await client.join("overflow"), { ok: false, reason: "capacity" });
  const result = await client.patch(element, null, {});
  assert.equal(result.ok, true);
  assert.deepEqual(await peer.receive(), result.data);
});

test("repeated joins are throttled per socket", async (t) => {
  const { connect } = await startRoom(t);
  const client = await connect();
  for (let i = 0; i < 7; i++) assert.equal((await client.join("default")).ok, true);
  assert.deepEqual(await client.join("default"), { ok: false, reason: "busy" });
  assert.equal((await (await connect()).join("default")).ok, true);
});

test("a slow Engine.IO connection is closed when its outgoing queue grows", async (t) => {
  const gateway = new BoardSyncGateway(new BoardSyncService(), null);
  const connection = new EventEmitter();
  connection.close = t.mock.fn();
  gateway.handleConnection({ conn: connection });

  const data = "x".repeat(7 * 1024 * 1024);
  connection.emit("packetCreate", { data });
  connection.emit("flush");
  connection.emit("packetCreate", { data });
  await Promise.resolve();
  assert.equal(connection.close.mock.callCount(), 0);

  connection.emit("packetCreate", { data });
  connection.emit("packetCreate", { data });
  await Promise.resolve();
  assert.deepEqual(
    connection.close.mock.calls.map(({ arguments: args }) => args),
    [[true]],
  );
});

test("production REST and browser Upgrade reject localhost when no origins are configured", async (t) => {
  const { url, connect, openSocket } = await startRoom(
    t,
    readHttpConfig({ NODE_ENV: "production" }),
  );
  const origin = "http://localhost:3000";
  const logout = await fetch(new URL("/api/v1/auth/logout", url), {
    method: "POST",
    headers: { Origin: origin },
  });
  assert.equal(logout.status, 403);
  assert.equal(logout.headers.get("access-control-allow-origin"), null);

  const socket = openSocket({
    reconnection: false,
    extraHeaders: { Origin: origin },
  });
  const result = Promise.race([
    once(socket, "connect_error", { signal: AbortSignal.timeout(timeout) }).then(() => "rejected"),
    once(socket, "connect", { signal: AbortSignal.timeout(timeout) }).then(() => "accepted"),
  ]);
  socket.connect();
  assert.equal(await result, "rejected");
  assert.deepEqual((await connect()).snapshot, emptySnapshot);
});

test(
  "switching, leaving and disconnecting release each membership once",
  { timeout },
  async (t) => {
    const { connect, service } = await startRoom(t);
    const observed = [];
    let onRelease;
    const original = service.releaseBoard;
    t.mock.method(service, "releaseBoard", (id) => {
      original.call(service, id);
      observed.push(id);
      onRelease?.();
    });
    const client = await connect("first");
    const peer = await connect("second");
    assert.equal((await client.join("second")).ok, true);
    assert.deepEqual(await client.leave("second"), { ok: true });

    const lastReleased = new Promise((resolve) => {
      onRelease = resolve;
    });
    peer.socket.disconnect();
    await lastReleased;
    assert.deepEqual(observed, ["first", "second", "second"]);
  },
);
