import "reflect-metadata";
import assert from "node:assert/strict";
import { on, once } from "node:events";
import { test } from "node:test";
import { Test } from "@nestjs/testing";
import { BoardJoinAckSchema, BoardLeaveAckSchema, BoardPatchAckSchema } from "@packages/contracts";
import { io } from "socket.io-client";
import { AppModule } from "../dist/app.module.js";
import { authConfig, readAuthConfig } from "../dist/config/auth.config.js";
import { configureApp } from "../dist/configure-app.js";
import { PrismaService } from "../dist/prisma/prisma.service.js";

const file = {
  id: "image-file",
  mimeType: "image/png",
  dataURL:
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==",
  created: 0,
};
const fileWithMetadata = { ...file, lastRetrieved: 1000, version: 2 };
const element = { id: "image-element", isDeleted: false, type: "image", fileId: file.id };
const updatedElement = { ...element, x: 100 };

const timeout = 5_000;
const emptySnapshot = { elements: [], files: {} };
const testAuthConfig = readAuthConfig({
  JWT_ACCESS_SECRET: "test-access-secret-at-least-32-characters",
});

async function listen(port = 0) {
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(authConfig.KEY)
    .useValue(testAuthConfig)
    .overrideProvider(PrismaService)
    .useValue({ $queryRaw: async () => [{ "?column?": 1 }] })
    .compile();
  const app = module.createNestApplication({ logger: false });
  configureApp(app);
  await app.listen(port, "127.0.0.1");
  return app;
}

async function startRoom(t) {
  let app = await listen();
  const url = await app.getUrl();
  const { port } = new URL(url);
  const sockets = [];
  t.after(async () => {
    for (const socket of sockets) socket.disconnect();
    await app?.close();
  });

  async function connect(boardId = "default") {
    const socket = io(url, {
      autoConnect: false,
      forceNew: true,
      path: "/board-sync",
      transports: ["websocket"],
      reconnectionDelay: 50,
    });
    sockets.push(socket);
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
    app = await listen(Number(port));
  }

  return { connect, restart, url };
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

  const rectangle = { id: "rectangle", type: "rectangle", isDeleted: false };
  const data = { elements: [{ element: rectangle, revision: 1 }], files: {} };

  assert.deepEqual(await sender.patch(rectangle, null, {}), { ok: true, data });
  assert.deepEqual(await peer.receive(), data);
  const moved = { elements: [{ element: { ...rectangle, x: 200 }, revision: 2 }], files: {} };
  assert.deepEqual(await peer.patch(moved.elements[0].element, 1, {}), { ok: true, data: moved });
  assert.deepEqual(await sender.receive(), moved);
});

test("global HTTP auth guards protect REST while Socket.IO keeps its existing protocol", async (t) => {
  const { connect, url } = await startRoom(t);
  const me = await fetch(new URL("/api/v1/auth/me", url));
  assert.equal(me.status, 401);

  const otherOrigin = await fetch(new URL("/api/v1/auth/logout", url), {
    method: "POST",
    headers: { Origin: "https://untrusted.example" },
  });
  assert.equal(otherOrigin.status, 403);

  const client = await connect("without-jwt");
  assert.deepEqual(client.snapshot, emptySnapshot);
  assert.deepEqual(await client.patch(element, null, {}), {
    ok: true,
    data: { elements: [{ element, revision: 1 }], files: {} },
  });
  assert.deepEqual(await client.leave("without-jwt"), { ok: true });
});

test("BoardSyncGateway accepts a linked move atomically and rejects the competing stale move", async (t) => {
  const { connect } = await startRoom(t);
  const sender = await connect();
  const peer = await connect();
  const sticker = {
    id: "sticker",
    type: "rectangle",
    isDeleted: false,
    boundElements: [{ id: "label", type: "text" }],
  };
  const label = { id: "label", type: "text", isDeleted: false, containerId: sticker.id };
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
  assert.deepEqual(conflict, { ok: false, elements: entries(moved, 2) });
  assert.deepEqual(await loser.receive(), data(moved, 2));

  const deleted = moved.map((element) => ({ ...element, isDeleted: true }));
  const partial = await loser.socket.timeout(timeout).emitWithAck("patch", {
    changes: [
      { element: deleted[0], baseRevision: 2 },
      { element: deleted[1], baseRevision: 1 },
    ],
    files: {},
  });
  assert.deepEqual(partial, { ok: false, elements: entries(moved, 2) });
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
  const rejected = { ok: false, elements: [] };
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
  assert.deepEqual(await client.patch(updatedElement, 1, {}), { ok: false, elements: [] });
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
    assert.deepEqual(await client.join(boardId), { ok: false });
    assert.deepEqual(await client.leave(boardId), { ok: false });
  }
  assert.equal((await client.patch(element, null, {})).ok, true);
  assert.equal((await connect("valid-Board_1")).snapshot.elements.length, 1);
});

for (const [name, validFile] of [
  ["with required fields", file],
  ["with lastRetrieved and version", fileWithMetadata],
  ["with the binary MIME type", { ...file, mimeType: "application/octet-stream" }],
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
      { ok: false, elements: [] },
    );

    const newcomer = await connect();
    assert.deepEqual(newcomer.snapshot, data);

    // The peer must receive this patch next, with no messages from the rejected patch.
    const nextData = { elements: [{ element: updatedElement, revision: 2 }], files: {} };
    assert.deepEqual(await sender.patch(updatedElement, 1, {}), { ok: true, data: nextData });
    assert.deepEqual(await peer.receive(), nextData);
  });
}
