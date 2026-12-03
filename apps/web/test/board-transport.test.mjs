import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { NodeWebSocket, Socket } from "socket.io-client";
import { createTransport } from "../src/widgets/board-editor/model/transport.ts";

const responseTimeout = 5_000;
const reconnectDelay = 1_500; // Верхняя граница первой попытки с jitter Socket.IO.
const patch = { changes: [], files: {} };
const snapshot = { elements: [], files: {} };
const patchAck = { ok: true, data: snapshot };
const snapshotMessage = { event: "snapshot", data: snapshot };

function setup(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sockets = [];
  // Подменяем только WebSocket. Декодирование, reconnect, буфер и ACK обрабатывает Socket.IO.
  t.mock.method(NodeWebSocket.prototype, "createSocket", () => {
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
  const transport = createTransport({
    onMessage: (message) => messages.push(message),
    onReconnect,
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
    // Engine.IO OPEN, затем Socket.IO CONNECT и событие snapshot.
    socket.onopen();
    socket.receive(
      `0${JSON.stringify({ sid, upgrades: [], pingInterval: 25_000, pingTimeout: 20_000 })}`,
    );
    assert.deepEqual(socket.sent, ["40"]);
    socket.receive(`40${JSON.stringify({ sid })}`);
    if (withSnapshot) socket.receive(`42${JSON.stringify(["snapshot", snapshot])}`);
    await setImmediate();
    assert.equal(transport.isOpen(), true);
    return socket;
  }

  return { transport, sockets, messages, onReconnect, open, advance };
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
  assert.deepEqual(first.sent, ["40"]);

  await advance(reconnectDelay);
  const second = await open();
  await advance(responseTimeout);
  assert.deepEqual(second.sent, ["40"]);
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

  await advance(1_500);
  assert.equal(second.closed, false);
  await advance(3_500);
  assert.equal(second.closed, true);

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
  assert.match(first.sent.at(-1), /^420\[/);
  await advance(2_000);
  first.drop();

  await advance(reconnectDelay);
  const second = await open();
  transport.send(patch);
  assert.match(second.sent.at(-1), /^421\[/);
  second.receive(`430${JSON.stringify([patchAck])}`);
  await advance(1_500);
  assert.deepEqual(messages, [snapshotMessage, snapshotMessage]);
  assert.equal(second.closed, false);

  await advance(3_500);
  assert.equal(second.closed, true);
  const third = await open();
  transport.send(patch);
  third.receive(`432${JSON.stringify([patchAck])}`);
  await setImmediate();
  await advance(responseTimeout);
  assert.equal(third.closed, false);
  assert.deepEqual(messages, [
    snapshotMessage,
    snapshotMessage,
    snapshotMessage,
    { event: "patch", data: snapshot, own: true },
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

  transport.dispose();
  assert.equal(socket.sendBuffer.length, 0);
  wire.receive(`430${JSON.stringify([patchAck])}`);
  await advance(responseTimeout + reconnectDelay);
  assert.equal(wire.closed, true);
  assert.equal(sockets.length, 1);
  assert.deepEqual(messages, [snapshotMessage]);
  assert.equal(onReconnect.mock.callCount(), 0);
});
