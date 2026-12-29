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
import { BoardAccessChanges } from "../dist/modules/boards/board-access-changes.js";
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
const defaultBoardId = "ac000000-0000-4000-8000-000000000001";
const firstBoardId = "ac000000-0000-4000-8000-000000000002";
const secondBoardId = "ac000000-0000-4000-8000-000000000003";
const thirdBoardId = "ac000000-0000-4000-8000-000000000004";
const missingBoardId = "ac000000-0000-4000-8000-000000000005";
const editorId = "ac000000-0000-4000-8000-000000000006";
const viewerId = "ac000000-0000-4000-8000-000000000007";
const strangerId = "ac000000-0000-4000-8000-000000000008";
const emptySnapshot = { elements: [], files: {} };
const testAuthConfig = readAuthConfig({ JWT_ACCESS_SECRET: TEST_SECRET });
const user = {
  id: USER_ID,
  email: EMAIL,
  name: "Аня",
  avatarUrl: null,
  createdAt: new Date("2026-12-02T10:00:00.000Z"),
};

function participantFor(socket, userId = USER_ID) {
  return { connectionId: socket.id, userId, username: user.name };
}

async function receivePresence(socket, event) {
  const [payload] = await once(socket, `board.presence.${event}`, {
    signal: AbortSignal.timeout(timeout),
  });
  return payload;
}

async function listen(port, http, prisma) {
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(authConfig.KEY)
    .useValue(testAuthConfig)
    .overrideProvider(httpConfig.KEY)
    .useValue(http)
    .overrideProvider(PrismaService)
    .useValue(prisma)
    .compile();
  const app = module.createNestApplication({ logger: false });
  configureApp(app);
  await app.listen(port, "127.0.0.1");
  return app;
}

async function startRoom(t, http = readHttpConfig({ NODE_ENV: "test" })) {
  const boards = new Map(
    [defaultBoardId, firstBoardId, secondBoardId, thirdBoardId].map((id) => [
      id,
      {
        id,
        ownerId: USER_ID,
        deletedAt: null,
        members: [
          { userId: editorId, role: "editor" },
          { userId: viewerId, role: "viewer" },
        ],
      },
    ]),
  );
  const prisma = {
    user: {
      findUnique: async ({ where: { id } }) =>
        [USER_ID, editorId, viewerId, strangerId].includes(id) ? { ...user, id } : null,
    },
    board: {
      async findUnique({ where: { id }, select }) {
        const board = boards.get(id);
        if (!board || board.deletedAt) return null;
        const { userId } = select.members.where;
        return { ...board, members: board.members.filter((member) => member.userId === userId) };
      },
      async update({ where: { id }, data }) {
        const updated = { ...boards.get(id), ...data };
        boards.set(id, updated);
        return updated;
      },
    },
    async $queryRaw(query, boardId, userId) {
      if (boardId === undefined) return [{ "?column?": 1 }];
      const board = boards.get(boardId);
      if (query.join("").includes("FOR SHARE")) {
        return board.members.filter((member) => member.userId === userId);
      }
      return board &&
        !board.deletedAt &&
        (board.ownerId === userId || board.members.some((member) => member.userId === userId))
        ? [{ ownerId: board.ownerId }]
        : [];
    },
    $executeRaw: async () => 0,
    $transaction: async (run) => run(prisma),
  };
  let app = await listen(0, http, prisma);
  const url = await app.getUrl();
  const jwt = app.get(JwtService);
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

  async function connect(boardId = defaultBoardId, options) {
    const socket = openSocket(options);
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
      role: joined?.role,
      participants: joined?.participants,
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
    app = await listen(Number(port), http, prisma);
  }

  return {
    accessToken,
    accessChanges: app.get(BoardAccessChanges),
    boards,
    connect,
    jwt,
    openSocket,
    prisma,
    restart,
    url,
    service: app.get(BoardSyncService),
  };
}

test("join lists other connections and announces each tab of the same user only once", async (t) => {
  const { connect } = await startRoom(t);
  const first = await connect();
  assert.deepEqual(first.participants, []);

  const joined = receivePresence(first.socket, "joined");
  const second = await connect();
  assert.notEqual(first.socket.id, second.socket.id);
  assert.deepEqual(second.participants, [participantFor(first.socket)]);
  assert.deepEqual(await joined, {
    boardId: defaultBoardId,
    participant: participantFor(second.socket),
  });

  const announcements = t.mock.fn();
  first.socket.on("board.presence.joined", announcements);
  assert.deepEqual((await second.join(defaultBoardId)).participants, [
    participantFor(first.socket),
  ]);
  assert.deepEqual((await first.join(defaultBoardId)).participants, [
    participantFor(second.socket),
  ]);
  assert.equal(announcements.mock.callCount(), 0);
});

test("disconnect removes a tab and reconnect joins with a new connection and no old cursor", async (t) => {
  const { connect } = await startRoom(t);
  const peer = await connect();
  const tab = await connect();
  const originalId = tab.socket.id;
  const cursor = receivePresence(peer.socket, "cursor");
  tab.socket.emit("board.presence.cursor", { boardId: defaultBoardId, x: -10, y: 20 });
  await cursor;

  const left = receivePresence(peer.socket, "left");
  const reconnected = once(tab.socket, "connect", { signal: AbortSignal.timeout(timeout) });
  tab.socket.io.engine.close();
  assert.deepEqual(await left, { boardId: defaultBoardId, connectionId: originalId });
  await reconnected;
  assert.notEqual(tab.socket.id, originalId);
  assert.deepEqual((await peer.join(defaultBoardId)).participants, []);

  const joined = receivePresence(peer.socket, "joined");
  assert.deepEqual((await tab.join(defaultBoardId)).participants, [participantFor(peer.socket)]);
  assert.deepEqual(await joined, {
    boardId: defaultBoardId,
    participant: participantFor(tab.socket),
  });
});

test("owner, editor and viewer cursors are shared without changing scene revisions", async (t) => {
  const { connect, jwt, service } = await startRoom(t);
  const owner = await connect();
  const editor = await connect(defaultBoardId, {
    auth: { accessToken: jwt.sign({ sub: editorId }) },
  });
  const viewer = await connect(defaultBoardId, {
    auth: { accessToken: jwt.sign({ sub: viewerId }) },
  });
  const initial = await owner.patch(element, null, {});
  assert.equal(initial.ok, true);
  await Promise.all([editor.receive(), viewer.receive()]);
  const apply = t.mock.method(service, "applyPatch");

  for (const [sender, ...peers] of [
    [owner, editor, viewer],
    [editor, viewer, owner],
    [viewer, owner, editor],
  ]) {
    const position = { boardId: defaultBoardId, x: -5.25, y: 0 };
    const received = peers.map(({ socket }) => receivePresence(socket, "cursor"));
    sender.socket.emit("board.presence.cursor", position);
    for (const cursor of await Promise.all(received)) {
      assert.deepEqual(cursor, { ...position, connectionId: sender.socket.id });
    }
  }

  const { participants } = await owner.join(defaultBoardId);
  assert.deepEqual(participants, [
    { ...participantFor(editor.socket, editorId), cursor: { x: -5.25, y: 0 } },
    { ...participantFor(viewer.socket, viewerId), cursor: { x: -5.25, y: 0 } },
  ]);
  assert.equal(apply.mock.callCount(), 0);
  assert.deepEqual(service.getSnapshot(defaultBoardId), initial.data);
  assert.deepEqual(await owner.patch(updatedElement, 1, {}), {
    ok: true,
    data: { elements: [{ element: updatedElement, revision: 2 }], files: {} },
  });
});

test("cursors are accepted only from the joined board with valid coordinates and server identity", async (t) => {
  const { connect, accessChanges } = await startRoom(t);
  const sender = await connect();
  const peer = await connect();
  const other = await connect(secondBoardId);
  const unjoined = await connect(null);
  const outside = t.mock.fn();
  other.socket.on("board.presence.cursor", outside);
  sender.socket.on("board.presence.cursor", outside);

  const position = { boardId: defaultBoardId, x: 1, y: 2 };
  for (const invalid of [
    { ...position, boardId: "invalid" },
    { ...position, boardId: secondBoardId },
    { ...position, x: Infinity },
    { ...position, y: "2" },
    { ...position, connectionId: peer.socket.id },
  ]) {
    sender.socket.emit("board.presence.cursor", invalid);
  }
  unjoined.socket.emit("board.presence.cursor", position);
  await unjoined.leave(defaultBoardId);
  await sender.join(defaultBoardId);

  const finishChange = accessChanges.beginChange(defaultBoardId);
  try {
    sender.socket.emit("board.presence.cursor", position);
    assert.deepEqual(await sender.patch(element, null, {}), { ok: false, reason: "busy" });
  } finally {
    finishChange(false);
  }
  assert.deepEqual((await peer.join(defaultBoardId)).participants, [participantFor(sender.socket)]);
  assert.deepEqual((await other.join(secondBoardId)).participants, []);

  const received = receivePresence(peer.socket, "cursor");
  sender.socket.emit("board.presence.cursor", position);
  assert.deepEqual(await received, { ...position, connectionId: sender.socket.id });
  await sender.join(defaultBoardId);
  await other.join(secondBoardId);
  assert.equal(outside.mock.callCount(), 0);
});

test("presence excludes expired peers before their timers and rejects their cursors", async (t) => {
  const { connect, jwt } = await startRoom(t);
  const accessToken = jwt.sign({ sub: viewerId }, { expiresIn: 5 });
  const expired = await connect(defaultBoardId, { auth: { accessToken } });
  const ownerJoined = receivePresence(expired.socket, "joined");
  const owner = await connect();
  await ownerJoined;
  const expiredId = expired.socket.id;
  const leaked = t.mock.fn();
  expired.socket.onAny(leaked);
  t.mock.method(Date, "now", () => jwt.decode(accessToken).exp * 1000);

  const peer = await connect();
  assert.deepEqual(peer.participants, [participantFor(owner.socket)]);
  const received = receivePresence(peer.socket, "cursor");
  const position = { boardId: defaultBoardId, x: 1, y: 2 };
  owner.socket.emit("board.presence.cursor", position);
  assert.deepEqual(await received, { ...position, connectionId: owner.socket.id });

  const expiredCursor = t.mock.fn();
  peer.socket.on("board.presence.cursor", expiredCursor);
  const left = receivePresence(peer.socket, "left");
  const disconnected = once(expired.socket, "disconnect", { signal: AbortSignal.timeout(timeout) });
  expired.socket.emit("board.presence.cursor", position);
  const [reason] = await disconnected;
  assert.equal(reason, "io server disconnect");
  assert.deepEqual(await left, { boardId: defaultBoardId, connectionId: expiredId });
  assert.equal(leaked.mock.callCount(), 0);
  assert.equal(expiredCursor.mock.callCount(), 0);
});

test("cursor throttling keeps the last accepted position and resets the allowance after 40 ms", async (t) => {
  const { connect } = await startRoom(t);
  const sender = await connect();
  const peer = await connect();
  let now = Math.ceil(performance.now());
  t.mock.method(performance, "now", () => now);
  const cursors = [];
  peer.socket.on("board.presence.cursor", ({ x }) => cursors.push(x));

  const position = { boardId: defaultBoardId, x: 1, y: 2 };
  const first = receivePresence(peer.socket, "cursor");
  sender.socket.emit("board.presence.cursor", position);
  await first;
  now += 39;
  for (const x of [2, 3, 4]) {
    await sender.join(defaultBoardId);
    sender.socket.emit("board.presence.cursor", { ...position, x });
  }
  await sender.join(defaultBoardId);
  assert.deepEqual((await peer.join(defaultBoardId)).participants, [
    { ...participantFor(sender.socket), cursor: { x: 1, y: 2 } },
  ]);

  now += 1;
  const next = receivePresence(peer.socket, "cursor");
  sender.socket.emit("board.presence.cursor", { ...position, x: 5 });
  await next;
  assert.deepEqual(cursors, [1, 5]);
});

test("switching boards or leaving and rejoining allows the first cursor of the new membership", async (t) => {
  const { connect } = await startRoom(t);
  const sender = await connect(firstBoardId);
  const firstPeer = await connect(firstBoardId);
  const secondPeer = await connect(secondBoardId);
  const now = Math.ceil(performance.now());
  t.mock.method(performance, "now", () => now);

  async function expectCursor(boardId, peer, cursor) {
    sender.socket.emit("board.presence.cursor", { boardId, ...cursor });
    // ACK от отправителя подтверждает обработку события до чтения списка другим сокетом.
    assert.equal((await sender.join(boardId)).ok, true);
    assert.deepEqual((await peer.join(boardId)).participants, [
      { ...participantFor(sender.socket), cursor },
    ]);
  }

  await expectCursor(firstBoardId, firstPeer, { x: 1, y: 0 });
  assert.equal((await sender.join(secondBoardId)).ok, true);
  await expectCursor(secondBoardId, secondPeer, { x: 2, y: 0 });

  assert.deepEqual(await sender.leave(secondBoardId), { ok: true });
  assert.equal((await sender.join(secondBoardId)).ok, true);
  await expectCursor(secondBoardId, secondPeer, { x: 3, y: 0 });
});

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

  await connect(null, { auth: { accessToken, userId: editorId, username: "Подмена" } });
  assert.equal(connected.mock.callCount(), 1);
  assert.deepEqual(connected.mock.calls[0].arguments[0].data, {
    userId: USER_ID,
    username: user.name,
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

test("the JWT deadline disconnects a passive socket and releases its membership", async (t) => {
  const { connect, jwt, service } = await startRoom(t);
  const released = t.mock.method(service, "releaseBoard");
  const accessToken = jwt.sign({ sub: USER_ID }, { expiresIn: 2 });
  const { socket } = await connect(defaultBoardId, { auth: { accessToken } });
  const [reason] = await once(socket, "disconnect", { signal: AbortSignal.timeout(timeout) });

  assert.equal(reason, "io server disconnect");
  assert.equal(socket.connected, false);
  assert.deepEqual(
    released.mock.calls.map(({ arguments: args }) => args),
    [[defaultBoardId]],
  );
});

test("disconnect clears the socket's expiry timer", (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const gateway = new BoardSyncGateway(new BoardSyncService(), null, null, null, null);
  const client = new EventEmitter();
  client.conn = new EventEmitter();
  client.connected = true;
  client.data = { expiresAt: Date.now() + 1_000 };
  client.disconnect = t.mock.fn();

  gateway.handleConnection(client);
  client.emit("disconnect");
  t.mock.timers.tick(1_000);
  assert.equal(client.disconnect.mock.callCount(), 0);
});

test("an expired join is rejected before the board can be read", async (t) => {
  const { connect, jwt, prisma } = await startRoom(t);
  const accessToken = jwt.sign({ sub: USER_ID }, { expiresIn: 5 });
  const client = await connect(null, { auth: { accessToken } });
  const disconnected = once(client.socket, "disconnect", { signal: AbortSignal.timeout(timeout) });
  const read = t.mock.method(prisma.board, "findUnique");
  // Сдвигаем абсолютное время без исполнения таймера сокета.
  t.mock.method(Date, "now", () => jwt.decode(accessToken).exp * 1000);

  const [, [reason]] = await Promise.all([
    assert.rejects(client.join(defaultBoardId)),
    disconnected,
  ]);
  assert.equal(reason, "io server disconnect");
  assert.equal(read.mock.callCount(), 0);
});

test("a token that expires while reading access cannot receive a snapshot", async (t) => {
  const { connect, jwt, prisma, service } = await startRoom(t);
  const accessToken = jwt.sign({ sub: USER_ID }, { expiresIn: 5 });
  const client = await connect(null, { auth: { accessToken } });
  const disconnected = once(client.socket, "disconnect", { signal: AbortSignal.timeout(timeout) });
  const findUnique = prisma.board.findUnique;
  t.mock.method(prisma.board, "findUnique", async (args) => {
    const board = await findUnique(args);
    t.mock.method(Date, "now", () => jwt.decode(accessToken).exp * 1000);
    return board;
  });
  const snapshot = t.mock.method(service, "getSnapshot");

  await Promise.all([assert.rejects(client.join(defaultBoardId)), disconnected]);
  assert.equal(snapshot.mock.callCount(), 0);
});

test("an expired patch disconnects its sender without applying changes", async (t) => {
  const { connect, jwt, service } = await startRoom(t);
  const accessToken = jwt.sign({ sub: USER_ID }, { expiresIn: 5 });
  const client = await connect(defaultBoardId, { auth: { accessToken } });
  const disconnected = once(client.socket, "disconnect", { signal: AbortSignal.timeout(timeout) });
  t.mock.method(Date, "now", () => jwt.decode(accessToken).exp * 1000);

  const [, [reason]] = await Promise.all([
    assert.rejects(client.patch(element, null, {})),
    disconnected,
  ]);
  assert.equal(reason, "io server disconnect");
  assert.deepEqual(service.getSnapshot(defaultBoardId), emptySnapshot);
});

test("a broadcast skips an expired receiver even before its timer runs", async (t) => {
  const { connect, jwt } = await startRoom(t);
  const accessToken = jwt.sign({ sub: viewerId }, { expiresIn: 5 });
  const viewer = await connect(defaultBoardId, { auth: { accessToken } });
  const owner = await connect();
  const peer = await connect();
  const leaked = t.mock.fn();
  viewer.socket.on("patch", leaked);
  const disconnected = once(viewer.socket, "disconnect", { signal: AbortSignal.timeout(timeout) });
  t.mock.method(Date, "now", () => jwt.decode(accessToken).exp * 1000);

  const applied = await owner.patch(element, null, {});
  assert.equal(applied.ok, true);
  assert.deepEqual(await peer.receive(), applied.data);
  await disconnected;
  assert.equal(leaked.mock.callCount(), 0);
});

test("join hides unavailable boards without reserving or returning their scene", async (t) => {
  const { boards, connect, jwt, service } = await startRoom(t);
  const owner = await connect();
  assert.equal((await owner.patch(element, null, {})).ok, true);
  boards.get(firstBoardId).deletedAt = new Date();

  const client = await connect(null, { auth: { accessToken: jwt.sign({ sub: strangerId }) } });
  const reserve = t.mock.method(service, "retainBoard");
  const snapshot = t.mock.method(service, "getSnapshot");
  for (const boardId of [defaultBoardId, firstBoardId, missingBoardId]) {
    assert.deepEqual(await client.join(boardId), { ok: false, reason: "not-found" });
  }
  assert.deepEqual(await client.patch(updatedElement, 1, {}), { ok: false, reason: "not-joined" });
  assert.equal(reserve.mock.callCount(), 0);
  assert.equal(snapshot.mock.callCount(), 0);
});

test("a repeated join that discovers loss of access clears the old subscription", async (t) => {
  const { boards, connect, jwt } = await startRoom(t);
  const editor = await connect(defaultBoardId, {
    auth: { accessToken: jwt.sign({ sub: editorId }) },
  });
  const disconnected = once(editor.socket, "disconnect", { signal: AbortSignal.timeout(timeout) });
  const board = boards.get(defaultBoardId);
  board.members = board.members.filter(({ userId }) => userId !== editorId);

  assert.deepEqual(await editor.join(defaultBoardId), { ok: false, reason: "not-found" });
  await disconnected;
});

test("viewer receives updates but cannot edit elements or files, and patch does not query Prisma", async (t) => {
  const { connect, jwt, prisma, service } = await startRoom(t);
  const editor = await connect(defaultBoardId, {
    auth: { accessToken: jwt.sign({ sub: editorId }) },
  });
  const viewer = await connect(defaultBoardId, {
    auth: { accessToken: jwt.sign({ sub: viewerId }) },
  });
  assert.equal(editor.role, "editor");
  assert.equal(viewer.role, "viewer");
  assert.deepEqual(viewer.snapshot, emptySnapshot);

  const transaction = t.mock.method(prisma, "$transaction");
  const findBoard = t.mock.method(prisma.board, "findUnique");
  const findUser = t.mock.method(prisma.user, "findUnique");
  const forbidden = { ok: false, reason: "forbidden" };
  assert.deepEqual(await viewer.patch(element, null, {}), forbidden);
  const files = { [file.id]: file };
  assert.deepEqual(
    await viewer.socket.timeout(timeout).emitWithAck("patch", { changes: [], files }),
    forbidden,
  );
  assert.deepEqual(service.getSnapshot(defaultBoardId), emptySnapshot);

  const accepted = await editor.patch(element, null, files);
  assert.equal(accepted.ok, true);
  assert.deepEqual(await viewer.receive(), accepted.data);
  assert.equal(transaction.mock.callCount(), 0);
  assert.equal(findBoard.mock.callCount(), 0);
  assert.equal(findUser.mock.callCount(), 0);
});

test("REST deletion blocks joins and patches until commit and disconnects passive readers", async (t) => {
  const { accessToken, connect, jwt, prisma, url } = await startRoom(t);
  const owner = await connect();
  const viewer = await connect(defaultBoardId, {
    auth: { accessToken: jwt.sign({ sub: viewerId }) },
  });
  const newcomer = await connect(null);
  const otherBoard = await connect(firstBoardId);
  const beforeCommit = Promise.withResolvers();
  const commit = Promise.withResolvers();
  t.after(() => commit.resolve());
  const transaction = prisma.$transaction;
  t.mock.method(prisma, "$transaction", async (run, options) => {
    const result = await transaction(run, options);
    if (options.isolationLevel === "ReadCommitted") {
      beforeCommit.resolve();
      await commit.promise;
    }
    return result;
  });

  const deletion = fetch(new URL(`/api/v1/boards/${defaultBoardId}`, url), {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await beforeCommit.promise;
  assert.equal(viewer.socket.connected, true);
  assert.deepEqual(await owner.patch(element, null, {}), { ok: false, reason: "busy" });
  assert.deepEqual(await newcomer.join(defaultBoardId), { ok: false, reason: "busy" });
  assert.equal((await otherBoard.patch(element, null, {})).ok, true);

  const disconnected = [owner, viewer].map(({ socket }) =>
    once(socket, "disconnect", { signal: AbortSignal.timeout(timeout) }),
  );
  commit.resolve();
  assert.equal((await deletion).status, 204);
  await Promise.all(disconnected);
  assert.deepEqual(await newcomer.join(defaultBoardId), { ok: false, reason: "not-found" });
  assert.equal(otherBoard.socket.connected, true);
});

test("a failed delete keeps the sockets and releases the access block", async (t) => {
  const { accessToken, connect, jwt, prisma, url } = await startRoom(t);
  const owner = await connect();
  const viewer = await connect(defaultBoardId, {
    auth: { accessToken: jwt.sign({ sub: viewerId }) },
  });
  const beforeRollback = Promise.withResolvers();
  const rollback = Promise.withResolvers();
  t.after(() => rollback.resolve());
  t.mock.method(prisma.board, "update", async () => {
    beforeRollback.resolve();
    await rollback.promise;
    throw new Error("write aborted");
  });

  const deletion = fetch(new URL(`/api/v1/boards/${defaultBoardId}`, url), {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await beforeRollback.promise;
  assert.deepEqual(await owner.patch(element, null, {}), { ok: false, reason: "busy" });
  rollback.resolve();
  assert.equal((await deletion).status, 500);

  const result = await owner.patch(element, null, {});
  assert.equal(result.ok, true);
  assert.deepEqual(await viewer.receive(), result.data);
  assert.equal((await connect()).role, "owner");
});

test("an unconfirmed commit disconnects the sockets before cached access can be used again", async (t) => {
  const { accessToken, connect, prisma, url } = await startRoom(t);
  const owner = await connect();
  const newcomer = await connect(null);
  const transaction = prisma.$transaction;
  t.mock.method(prisma, "$transaction", async (run, options) => {
    const result = await transaction(run, options);
    if (options.isolationLevel === "ReadCommitted") throw new Error("commit reply lost");
    return result;
  });
  const disconnected = once(owner.socket, "disconnect", { signal: AbortSignal.timeout(timeout) });
  const response = await fetch(new URL(`/api/v1/boards/${defaultBoardId}`, url), {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  assert.equal(response.status, 500);
  await disconnected;
  assert.deepEqual(await newcomer.join(defaultBoardId), { ok: false, reason: "not-found" });
});

test("a member revoke disconnects every tab only on that board and rejects a stale join", async (t) => {
  const { accessChanges, boards, connect, jwt, prisma } = await startRoom(t);
  const editor = { auth: { accessToken: jwt.sign({ sub: editorId }) } };
  const tabs = [await connect(defaultBoardId, editor), await connect(defaultBoardId, editor)];
  const unaffected = await connect(firstBoardId, editor);
  const owner = await connect();
  const viewer = await connect(defaultBoardId, {
    auth: { accessToken: jwt.sign({ sub: viewerId }) },
  });
  const newcomer = await connect(null, editor);

  const readStarted = Promise.withResolvers();
  const finishRead = Promise.withResolvers();
  t.after(() => finishRead.resolve());
  const findUnique = prisma.board.findUnique;
  const heldRead = t.mock.method(prisma.board, "findUnique", async (args) => {
    const board = await findUnique(args);
    readStarted.resolve();
    await finishRead.promise;
    return board;
  });
  const joining = newcomer.join(defaultBoardId);
  await readStarted.promise;

  const departures = [];
  owner.socket.on("board.presence.left", (event) => departures.push(event));
  const leaked = t.mock.fn();
  const revokedIds = tabs.map(({ socket }) => {
    socket.on("board.presence.left", leaked);
    return socket.id;
  });
  unaffected.socket.on("board.presence.left", leaked);
  const disconnected = tabs.map(({ socket }) =>
    once(socket, "disconnect", { signal: AbortSignal.timeout(timeout) }),
  );
  const finishChange = accessChanges.beginChange(defaultBoardId, editorId);
  const board = boards.get(defaultBoardId);
  board.members = board.members.filter(({ userId }) => userId !== editorId);
  finishChange(true);
  await Promise.all(disconnected);
  assert.equal(unaffected.socket.connected, true);

  finishRead.resolve();
  assert.deepEqual(await joining, { ok: false, reason: "busy" });
  heldRead.mock.restore();
  assert.deepEqual(await newcomer.join(defaultBoardId), { ok: false, reason: "not-found" });
  assert.deepEqual(await newcomer.patch(element, null, {}), { ok: false, reason: "not-joined" });
  assert.deepEqual((await owner.join(defaultBoardId)).participants, [
    participantFor(viewer.socket, viewerId),
  ]);
  assert.deepEqual(
    departures,
    revokedIds.map((connectionId) => ({ boardId: defaultBoardId, connectionId })),
  );
  assert.deepEqual((await unaffected.join(firstBoardId)).participants, []);
  assert.equal(leaked.mock.callCount(), 0);

  const result = await owner.patch(element, null, {});
  assert.equal(result.ok, true);
  assert.deepEqual(await viewer.receive(), result.data);
});

test("a failed socket disconnect releases the access block and removes stale board access", async (t) => {
  const { accessChanges, boards, connect, jwt } = await startRoom(t);
  const auth = { accessToken: jwt.sign({ sub: editorId }) };
  const first = await connect(defaultBoardId, { auth });
  const second = await connect(defaultBoardId, { auth });
  const owner = await connect();
  const disconnectError = new Error("disconnect failed");
  const disconnect = Socket.prototype.disconnect;
  const failedId = first.socket.id;
  const disconnectMock = t.mock.method(Socket.prototype, "disconnect", function (close) {
    if (this.id === failedId) throw disconnectError;
    return disconnect.call(this, close);
  });
  const secondDisconnected = once(second.socket, "disconnect", {
    signal: AbortSignal.timeout(timeout),
  });

  const finishChange = accessChanges.beginChange(defaultBoardId, editorId);
  const board = boards.get(defaultBoardId);
  board.members = board.members.filter(({ userId }) => userId !== editorId);
  try {
    assert.throws(() => finishChange(true), disconnectError);
  } finally {
    disconnectMock.mock.restore();
  }
  await secondDisconnected;

  assert.equal(accessChanges.isChanging(defaultBoardId), false);
  assert.equal(first.socket.connected, true);
  const received = t.mock.fn();
  first.socket.on("patch", received);
  const result = await owner.patch(element, null, {});
  assert.equal(result.ok, true);
  assert.deepEqual(await first.patch(updatedElement, 1, {}), { ok: false, reason: "not-joined" });
  assert.deepEqual(await first.join(defaultBoardId), { ok: false, reason: "not-found" });
  assert.equal(received.mock.callCount(), 0);
  assert.deepEqual((await connect()).snapshot, result.data);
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
  const sender = await connect(defaultBoardId);
  assert.equal((await sender.patch(element, null, {})).ok, true);

  const originalId = sender.socket.id;
  const reconnected = once(sender.socket, "connect", { signal: AbortSignal.timeout(timeout) });
  await restart();
  await reconnected;

  assert.deepEqual(await sender.join(defaultBoardId), {
    ok: true,
    boardId: defaultBoardId,
    role: "owner",
    snapshot: emptySnapshot,
    participants: [],
  });
  assert.notEqual(sender.socket.id, originalId);
  assert.deepEqual(await sender.patch(updatedElement, null, {}), {
    ok: true,
    data: { elements: [{ element: updatedElement, revision: 1 }], files: {} },
  });
});

test("boards isolate broadcasts, element IDs, files and revisions", async (t) => {
  const { connect } = await startRoom(t);
  const first = await connect(firstBoardId);
  const second = await connect(secondBoardId);
  const secondPeer = await connect(secondBoardId);
  const firstFiles = { [file.id]: file };
  const secondFiles = { [file.id]: fileWithMetadata };

  assert.equal((await first.patch(element, null, firstFiles)).ok, true);
  assert.equal((await first.patch(updatedElement, 1, {})).ok, true);
  assert.deepEqual(second.snapshot, emptySnapshot);

  const expected = { elements: [{ element, revision: 1 }], files: secondFiles };
  // A boardId in patch cannot change the destination selected by board.join.
  const result = await second.socket.timeout(timeout).emitWithAck("patch", {
    boardId: firstBoardId,
    changes: [{ element, baseRevision: null }],
    files: secondFiles,
  });
  assert.deepEqual(result, { ok: true, data: expected });
  assert.deepEqual(await secondPeer.receive(), expected);
  const firstPeer = await connect(firstBoardId);
  const latest = { ...updatedElement, x: 300 };
  const firstPatch = { elements: [{ element: latest, revision: 3 }], files: {} };
  assert.deepEqual(await firstPeer.patch(latest, 2, {}), { ok: true, data: firstPatch });
  assert.deepEqual(await first.receive(), firstPatch);

  assert.deepEqual((await connect(firstBoardId)).snapshot, { ...firstPatch, files: firstFiles });
  assert.deepEqual((await connect(secondBoardId)).snapshot, expected);
});

test("a socket can only patch its joined board and stops receiving updates after switching or leaving", async (t) => {
  const { connect } = await startRoom(t);
  const client = await connect(null);
  const first = await connect(firstBoardId);
  const second = await connect(secondBoardId);
  const rejected = { ok: false, reason: "not-joined" };
  assert.deepEqual(await client.patch(element, null, {}), rejected);

  const patchFirst = await first.patch(element, null, {});
  assert.deepEqual(await client.join(firstBoardId), {
    ok: true,
    boardId: firstBoardId,
    role: "owner",
    snapshot: patchFirst.data,
    participants: [participantFor(first.socket)],
  });
  const leftFirst = receivePresence(first.socket, "left");
  const joinedSecond = receivePresence(second.socket, "joined");
  assert.deepEqual(await client.join(secondBoardId), {
    ok: true,
    boardId: secondBoardId,
    role: "owner",
    snapshot: emptySnapshot,
    participants: [participantFor(second.socket)],
  });
  assert.deepEqual(await leftFirst, { boardId: firstBoardId, connectionId: client.socket.id });
  assert.deepEqual(await joinedSecond, {
    boardId: secondBoardId,
    participant: participantFor(client.socket),
  });
  assert.deepEqual(await client.leave(firstBoardId), { ok: false });
  assert.equal((await first.patch(updatedElement, 1, {})).ok, true);

  const patchSecond = await second.patch(element, null, {});
  assert.equal(patchSecond.ok, true);
  assert.deepEqual(await client.receive(), patchSecond.data);
  const leftSecond = receivePresence(second.socket, "left");
  assert.deepEqual(await client.leave(secondBoardId), { ok: true });
  assert.deepEqual(await leftSecond, { boardId: secondBoardId, connectionId: client.socket.id });
  assert.deepEqual(await client.patch(updatedElement, 1, {}), rejected);
  assert.equal((await second.patch(updatedElement, 1, {})).ok, true);

  const third = await connect(thirdBoardId);
  await client.join(thirdBoardId);
  const patchThird = await third.patch({ ...element, id: "third-element" }, null, {});
  assert.deepEqual(await client.receive(), patchThird.data);
});

test("rejoining after the last socket reconnects restores its board and revision", async (t) => {
  const { connect } = await startRoom(t);
  const client = await connect(defaultBoardId);
  const { socket } = client;
  const files = { [file.id]: file };
  const originalId = socket.id;
  assert.equal((await client.patch(element, null, files)).ok, true);

  const reconnected = once(socket, "connect", { signal: AbortSignal.timeout(timeout) });
  socket.io.engine.close();
  await reconnected;
  assert.notEqual(socket.id, originalId);
  assert.deepEqual(await client.patch(updatedElement, 1, {}), { ok: false, reason: "not-joined" });
  assert.deepEqual(await client.join(defaultBoardId), {
    ok: true,
    boardId: defaultBoardId,
    role: "owner",
    snapshot: { elements: [{ element, revision: 1 }], files },
    participants: [],
  });
  assert.deepEqual(await client.patch(updatedElement, 1, {}), {
    ok: true,
    data: { elements: [{ element: updatedElement, revision: 2 }], files: {} },
  });
});

test("invalid board IDs are rejected without changing membership", async (t) => {
  const { connect } = await startRoom(t);
  const client = await connect(defaultBoardId);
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
  assert.equal((await connect(defaultBoardId)).snapshot.elements.length, 1);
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
  assert.deepEqual(
    (await connect(defaultBoardId, { extraHeaders: { Origin: origin } })).snapshot,
    emptySnapshot,
  );
  assert.deepEqual((await connect(defaultBoardId)).snapshot, emptySnapshot);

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
  const client = await connect(firstBoardId);
  const peer = await connect(secondBoardId);
  const announcements = t.mock.fn();
  peer.socket.on("board.presence.joined", announcements);
  const snapshot = t.mock.method(service, "getSnapshot", () => {
    throw new Error("snapshot");
  });
  assert.deepEqual(await client.join(secondBoardId), { ok: false, reason: "internal" });
  snapshot.mock.restore();
  assert.deepEqual((await peer.join(secondBoardId)).participants, []);
  assert.equal(announcements.mock.callCount(), 0);
  assert.deepEqual(await client.patch(element, null, {}), { ok: false, reason: "not-joined" });

  assert.deepEqual(await client.join(firstBoardId), {
    ok: true,
    boardId: firstBoardId,
    role: "owner",
    snapshot: emptySnapshot,
    participants: [],
  });
  const leave = t.mock.method(Socket.prototype, "leave", () => {
    throw new Error("leave");
  });
  assert.deepEqual(await client.leave(firstBoardId), { ok: false });
  leave.mock.restore();

  const apply = t.mock.method(service, "applyPatch", () => {
    throw new Error("apply");
  });
  assert.deepEqual(await client.patch(element, null, {}), { ok: false, reason: "internal" });
  apply.mock.restore();
  assert.deepEqual(await client.leave(firstBoardId), { ok: true });
  assert.deepEqual(await client.join(secondBoardId), {
    ok: true,
    boardId: secondBoardId,
    role: "owner",
    snapshot: emptySnapshot,
    participants: [participantFor(peer.socket)],
  });
  assert.equal((await peer.patch(element, null, {})).ok, true);
  assert.deepEqual(await client.receive(), { elements: [{ element, revision: 1 }], files: {} });
});

test("join refuses capacity before leaving the current room", async (t) => {
  const { connect, service } = await startRoom(t);
  const client = await connect(firstBoardId);
  const peer = await connect(firstBoardId);
  for (let i = 1; i < MAX_BOARDS; i++) assert.equal(service.retainBoard(`other-${i}`), true);

  assert.deepEqual(await client.join(secondBoardId), { ok: false, reason: "capacity" });
  const result = await client.patch(element, null, {});
  assert.equal(result.ok, true);
  assert.deepEqual(await peer.receive(), result.data);
});

test("repeated joins are throttled per socket", async (t) => {
  const { connect } = await startRoom(t);
  const client = await connect();
  for (let i = 0; i < 7; i++) assert.equal((await client.join(defaultBoardId)).ok, true);
  assert.deepEqual(await client.join(defaultBoardId), { ok: false, reason: "busy" });
  assert.equal((await (await connect()).join(defaultBoardId)).ok, true);
});

test("a slow Engine.IO connection is closed when its outgoing queue grows", async (t) => {
  const gateway = new BoardSyncGateway(new BoardSyncService(), null, null, null, null);
  const connection = new EventEmitter();
  connection.close = t.mock.fn();
  gateway.handleConnection({
    conn: connection,
    connected: true,
    data: { expiresAt: Date.now() + 60_000 },
    once: connection.once.bind(connection),
  });
  t.after(() => connection.emit("disconnect"));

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
    const client = await connect(firstBoardId);
    const peer = await connect(secondBoardId);
    assert.equal((await client.join(secondBoardId)).ok, true);
    assert.deepEqual(await client.leave(secondBoardId), { ok: true });

    const lastReleased = new Promise((resolve) => {
      onRelease = resolve;
    });
    peer.socket.disconnect();
    await lastReleased;
    assert.deepEqual(observed, [firstBoardId, secondBoardId, secondBoardId]);
  },
);
