import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { NodeWebSocket, Socket } from "socket.io-client";
import { createTransport } from "../src/widgets/board-editor/model/transport.ts";

const responseTimeout = 5_000;
const reconnectDelay = 1_500; // Верхняя граница первой попытки с jitter Socket.IO.
const element = {
  id: "rectangle",
  isDeleted: false,
  type: "rectangle",
  x: 0,
  y: 0,
  width: 20,
  height: 20,
  angle: 0,
  groupIds: [],
  version: 1,
  versionNonce: 0,
};
const patch = { changes: [{ element, baseRevision: null }], files: {} };
const snapshot = { elements: [], files: {} };
const patchData = { elements: [{ element, revision: 1 }], files: {} };
const patchAck = { ok: true, data: patchData };
const boardId = "00000000-0000-4000-8000-000000000001";
const joinAck = { ok: true, boardId, role: "owner", snapshot };
const snapshotMessage = { event: "snapshot", data: snapshot };

function setup(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  globalThis.location = new URL("https://board.example.test:8443/board");
  t.after(() => {
    delete globalThis.location;
  });
  const sockets = [];
  // Подменяем только WebSocket. Декодирование, reconnect, буфер и ACK обрабатывает Socket.IO.
  t.mock.method(NodeWebSocket.prototype, "createSocket", (uri) => {
    const url = new URL(uri);
    assert.equal(url.origin, "wss://board.example.test:8443");
    assert.equal(url.pathname, "/board-sync");
    const sent = [];
    const socket = {
      sent,
      closed: false,
      send(data) {
        sent.push(data);
      },
      close() {
        this.closed = true;
      },
      receive(data) {
        this.onmessage({ data });
      },
      acknowledge(packet, ...results) {
        const [, id] = /^42(\d+)\[/.exec(packet);
        this.receive(`43${id}${JSON.stringify(results)}`);
      },
      drop() {
        this.close();
        this.onclose();
      },
    };
    sockets.push(socket);
    return socket;
  });

  const messages = [];
  const onReconnect = t.mock.fn();
  const onJoinRejected = t.mock.fn();
  const transport = createTransport({
    boardId,
    onMessage: (message) => messages.push(message),
    onReconnect,
    onJoinRejected,
  });
  t.after(() => transport.dispose());
  transport.connect();

  async function advance(ms) {
    t.mock.timers.tick(ms);
    await setImmediate();
  }

  async function open({ withSnapshot = true } = {}) {
    const socket = sockets.at(-1);
    const sid = String(sockets.length);
    assert.ok(socket && !socket.closed);
    // Engine.IO OPEN, затем Socket.IO CONNECT и ACK на board.join.
    socket.onopen();
    socket.receive(
      `0${JSON.stringify({ sid, upgrades: [], pingInterval: 25_000, pingTimeout: 20_000 })}`,
    );
    assert.deepEqual(socket.sent, ["40"]);
    socket.receive(`40${JSON.stringify({ sid })}`);
    await setImmediate();
    socket.joinPacket = socket.sent.at(-1);
    assert.deepEqual(JSON.parse(socket.joinPacket.slice(socket.joinPacket.indexOf("["))), [
      "board.join",
      { boardId },
    ]);
    assert.equal(transport.isOpen(), false);
    if (withSnapshot) socket.acknowledge(socket.joinPacket, joinAck);
    await setImmediate();
    assert.equal(transport.isOpen(), withSnapshot);
    return socket;
  }

  return { transport, sockets, messages, onReconnect, onJoinRejected, open, advance };
}

function sendAfterHeartbeatExpires(t, transport) {
  const now = Date.now();
  const clock = t.mock.method(Date, "now", () => now + 60_000);
  transport.send(patch);
  clock.mock.restore();
}

test("reconnect drops a patch buffered after the heartbeat expires", async (t) => {
  const { transport, messages, onReconnect, open, advance } = setup(t);
  const first = await open();

  sendAfterHeartbeatExpires(t, transport);
  await setImmediate();
  assert.equal(transport.isOpen(), false);
  assert.deepEqual(first.sent, ["40", first.joinPacket]);

  await advance(reconnectDelay);
  const second = await open();
  await advance(responseTimeout);
  assert.deepEqual(second.sent, ["40", second.joinPacket]);
  assert.deepEqual(messages, [snapshotMessage, snapshotMessage]);
  assert.equal(onReconnect.mock.callCount(), 1);
});

test("only the current connection's missing snapshot triggers a reconnect", async (t) => {
  const { sockets, messages, onReconnect, open, advance } = setup(t);
  const first = await open({ withSnapshot: false });
  await advance(2_000);
  first.drop();
  await advance(reconnectDelay);
  const second = await open({ withSnapshot: false });

  second.acknowledge(first.joinPacket, joinAck);
  first.acknowledge(first.joinPacket, joinAck);
  await setImmediate();
  assert.deepEqual(messages, []);

  await advance(1_500);
  assert.equal(second.closed, false);
  await advance(3_500);
  assert.equal(second.closed, true);

  await advance(250);
  const third = await open();
  await advance(responseTimeout);
  assert.equal(third.closed, false);
  assert.equal(sockets.length, 3);
  assert.deepEqual(messages, [snapshotMessage]);
  assert.equal(onReconnect.mock.callCount(), 2);
});

test("a stale ACK is ignored and only the latest unacknowledged patch times out", async (t) => {
  const { transport, messages, onReconnect, open, advance } = setup(t);
  const first = await open();
  transport.send(patch);
  const firstPatch = first.sent.at(-1);
  assert.match(firstPatch, /^42\d+\["patch",/);
  await advance(2_000);
  first.drop();

  await advance(reconnectDelay);
  const second = await open();
  transport.send(patch);
  assert.match(second.sent.at(-1), /^42\d+\["patch",/);
  second.acknowledge(firstPatch, patchAck);
  await advance(1_500);
  assert.deepEqual(messages, [snapshotMessage, snapshotMessage]);
  assert.equal(second.closed, false);

  await advance(3_500);
  assert.equal(second.closed, true);
  await advance(250);
  const third = await open();
  transport.send(patch);
  third.acknowledge(third.sent.at(-1), patchAck);
  await setImmediate();
  await advance(responseTimeout);
  assert.equal(third.closed, false);
  assert.deepEqual(messages, [
    snapshotMessage,
    snapshotMessage,
    snapshotMessage,
    { event: "patch", data: patchData, own: true },
  ]);
  assert.equal(onReconnect.mock.callCount(), 2);
});

test("dispose discards a buffered patch before Socket.IO cleans up its ACK", async (t) => {
  const { transport, sockets, messages, onReconnect, open, advance } = setup(t);
  const timeout = t.mock.method(Socket.prototype, "timeout");
  const wire = await open();
  sendAfterHeartbeatExpires(t, transport);
  const { this: socket } = timeout.mock.calls[0];
  assert.equal(socket.sendBuffer.length, 1);
  const [{ id: bufferedAckId }] = socket.sendBuffer;

  transport.dispose();
  assert.equal(socket.sendBuffer.length, 0);
  wire.receive(`43${bufferedAckId}${JSON.stringify([patchAck])}`);
  await advance(responseTimeout + reconnectDelay);
  assert.equal(wire.closed, true);
  assert.equal(sockets.length, 1);
  assert.deepEqual(messages, [snapshotMessage]);
  assert.equal(onReconnect.mock.callCount(), 0);
});

test("the transport waits for the joined board's snapshot before processing patches", async (t) => {
  const { transport, messages, open } = setup(t);
  const wire = await open({ withSnapshot: false });
  const incoming = `42${JSON.stringify(["patch", patchData])}`;
  assert.equal(transport.send(patch), false);
  wire.receive(incoming);
  await setImmediate();
  assert.deepEqual(wire.sent, ["40", wire.joinPacket]);
  assert.deepEqual(messages, []);

  wire.acknowledge(wire.joinPacket, joinAck);
  wire.receive(incoming);
  await setImmediate();
  assert.equal(transport.isOpen(), true);
  assert.deepEqual(messages, [snapshotMessage, { event: "patch", data: patchData }]);
});

test("an explicitly rejected join disconnects without false reconnect", async (t) => {
  const { transport, messages, sockets, onJoinRejected, onReconnect, open, advance } = setup(t);
  const wire = await open({ withSnapshot: false });
  wire.acknowledge(wire.joinPacket, { ok: false, reason: "capacity" });
  await setImmediate();
  await advance(responseTimeout);

  assert.equal(wire.closed, true);
  assert.equal(transport.isOpen(), false);
  assert.equal(onJoinRejected.mock.callCount(), 1);
  assert.equal(onReconnect.mock.callCount(), 0);
  assert.equal(sockets.length, 1);
  assert.deepEqual(messages, []);
});

for (const ack of [
  { ...joinAck, boardId: "00000000-0000-4000-8000-000000000002" },
  { ...joinAck, snapshot: {} },
]) {
  test("an invalid join ACK recovers with a fresh snapshot", async (t) => {
    const { transport, messages, onJoinRejected, onReconnect, open, advance } = setup(t);
    const wire = await open({ withSnapshot: false });
    wire.acknowledge(wire.joinPacket, ack);
    await setImmediate();

    assert.equal(wire.closed, true);
    assert.equal(transport.send(patch), false);
    assert.equal(onJoinRejected.mock.callCount(), 0);
    assert.equal(onReconnect.mock.callCount(), 1);
    assert.deepEqual(messages, []);

    await advance(250);
    await open();
    assert.deepEqual(messages, [snapshotMessage]);
  });
}

for (const ack of [[], [{ ok: true, data: { elements: [] } }], [{ ok: false, elements: [] }]]) {
  test("a missing or malformed patch ACK triggers a fresh join", async (t) => {
    const { transport, messages, onReconnect, open, advance } = setup(t);
    const wire = await open();
    assert.equal(transport.send(patch), true);
    wire.acknowledge(wire.sent.at(-1), ...ack);
    await setImmediate();
    assert.equal(wire.closed, true);
    assert.equal(onReconnect.mock.callCount(), 1);
    assert.deepEqual(messages, [snapshotMessage]);

    await advance(250);
    await open();
    assert.deepEqual(messages, [snapshotMessage, snapshotMessage]);
  });
}

test("a malformed broadcast reconnects and never reaches the editor", async (t) => {
  const { messages, onReconnect, open, advance } = setup(t);
  const wire = await open();
  wire.receive(`42${JSON.stringify(["patch", { elements: [{ element }], files: {} }])}`);
  await setImmediate();

  assert.equal(wire.closed, true);
  assert.equal(onReconnect.mock.callCount(), 1);
  assert.deepEqual(messages, [snapshotMessage]);
  await advance(250);
  await open();
  assert.deepEqual(messages, [snapshotMessage, snapshotMessage]);
});

test("validation and revision conflict ACKs reach the editor as different outcomes", async (t) => {
  const { transport, messages, onReconnect, open } = setup(t);
  const wire = await open();
  transport.send(patch);
  wire.acknowledge(wire.sent.at(-1), { ok: false, reason: "invalid" });
  await setImmediate();
  transport.send(patch);
  wire.acknowledge(wire.sent.at(-1), { ok: false, reason: "conflict", elements: [] });
  await setImmediate();

  assert.deepEqual(messages, [
    snapshotMessage,
    { event: "rejected", reason: "invalid", patch },
    { event: "conflict", data: { elements: [] } },
  ]);
  assert.equal(onReconnect.mock.callCount(), 0);
});

test("temporary join failure reopens the transport after the retry delay", async (t) => {
  const { messages, sockets, onJoinRejected, onReconnect, open, advance } = setup(t);
  const wire = await open({ withSnapshot: false });
  wire.acknowledge(wire.joinPacket, { ok: false, reason: "internal" });
  await setImmediate();
  assert.equal(wire.closed, true);
  assert.equal(onJoinRejected.mock.callCount(), 0);
  assert.equal(onReconnect.mock.callCount(), 1);
  await advance(249);
  assert.equal(sockets.length, 1);
  await advance(1);
  await open();
  assert.deepEqual(messages, [snapshotMessage]);
});

test("a successful ACK for another element causes a reconnect", async (t) => {
  const { transport, messages, onReconnect, open, advance } = setup(t);
  const wire = await open();
  transport.send(patch);
  wire.acknowledge(wire.sent.at(-1), {
    ok: true,
    data: { elements: [{ element: { ...element, id: "other" }, revision: 1 }], files: {} },
  });
  await setImmediate();
  assert.equal(wire.closed, true);
  assert.equal(onReconnect.mock.callCount(), 1);
  assert.deepEqual(messages, [snapshotMessage]);
  await advance(250);
  await open();
  assert.deepEqual(messages, [snapshotMessage, snapshotMessage]);
});

test("no-op ACKs may keep the element revision and return canonical file metadata", async (t) => {
  const { transport, messages, onReconnect, open } = setup(t);
  const wire = await open();
  const file = {
    id: "file",
    dataURL: "data:image/png;base64,AAAA",
    mimeType: "image/png",
    created: 0,
  };
  transport.send({
    changes: [{ element, baseRevision: 1 }],
    files: { [file.id]: { ...file, version: 2 } },
  });
  const data = { ...patchData, files: { [file.id]: file } };
  wire.acknowledge(wire.sent.at(-1), { ok: true, data });
  await setImmediate();
  assert.equal(onReconnect.mock.callCount(), 0);
  assert.deepEqual(messages, [snapshotMessage, { event: "patch", data, own: true }]);
});
