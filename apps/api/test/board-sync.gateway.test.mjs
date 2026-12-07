import "reflect-metadata";
import assert from "node:assert/strict";
import { on, once } from "node:events";
import { test } from "node:test";
import { Test } from "@nestjs/testing";
import { io } from "socket.io-client";
import { AppModule } from "../dist/app.module.js";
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

async function listen(port = 0) {
  const module = await Test.createTestingModule({ imports: [AppModule] })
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

  async function connect() {
    const socket = io(url, {
      autoConnect: false,
      forceNew: true,
      path: "/board-sync",
      transports: ["websocket"],
      reconnectionDelay: 50,
    });
    sockets.push(socket);
    const snapshot = once(socket, "snapshot", { signal: AbortSignal.timeout(timeout) });
    const patches = on(socket, "patch", { signal: AbortSignal.timeout(timeout) });
    socket.connect();

    async function receive() {
      const { value } = await patches.next();
      return value[0];
    }

    return {
      socket,
      snapshot: (await snapshot)[0],
      receive,
      patch(element, baseRevision, files) {
        return socket
          .timeout(timeout)
          .emitWithAck("patch", { changes: [{ element, baseRevision }], files });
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
  const sender = await connect();
  assert.equal((await sender.patch(element, null, {})).ok, true);

  const originalId = sender.socket.id;
  const snapshot = once(sender.socket, "snapshot", { signal: AbortSignal.timeout(timeout) });
  await restart();

  assert.deepEqual((await snapshot)[0], { elements: [], files: {} });
  assert.notEqual(sender.socket.id, originalId);
  assert.deepEqual(await sender.patch(updatedElement, null, {}), {
    ok: true,
    data: { elements: [{ element: updatedElement, revision: 1 }], files: {} },
  });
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
