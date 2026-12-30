import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { NodeWebSocket, Socket } from "socket.io-client";

const webSrc = new URL("../src/", import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(webSrc)) {
      if (specifier.startsWith("@/")) {
        return { url: new URL(`${specifier.slice(2)}.ts`, webSrc).href, shortCircuit: true };
      }
      if (specifier.startsWith("./")) return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});
const { clearAccessToken, getAccessToken, setAccessToken } = await import(
  "../src/shared/api/access-token.ts"
);
const { authRequest } = await import("../src/shared/api/request.ts");
const { refreshSession } = await import("../src/shared/api/refresh-session.ts");
const { logout } = await import("../src/entities/user/api/logout.ts");
const { createTransport } = await import("../src/widgets/board-editor/model/transport.ts");
hooks.deregister();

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
const snapshotMessage = { event: "snapshot", role: "owner", data: snapshot };
const connectPacket = (accessToken = "session-token") => `40${JSON.stringify({ accessToken })}`;
const otherBoardId = "00000000-0000-4000-8000-000000000002";
const participant = {
  connectionId: "first-tab",
  userId: "00000000-0000-4000-8000-000000000003",
  username: "Alex",
};
const secondTab = { ...participant, connectionId: "second-tab" };
const cursorEvent = "board.presence.cursor";

function sentCursors(wire) {
  return wire.sent
    .filter((packet) => packet.startsWith(`42["${cursorEvent}",`))
    .map((packet) => JSON.parse(packet.slice(2))[1]);
}

function setup(t) {
  setAccessToken("session-token");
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
      receiveEvent(event, data) {
        this.receive(`42${JSON.stringify([event, data])}`);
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
  const presence = [];
  const onReconnect = t.mock.fn();
  const onJoinRejected = t.mock.fn();
  const transport = createTransport({
    boardId,
    onMessage: (message) => messages.push(message),
    onPresenceChange: (participants) => presence.push(participants),
    onReconnect,
    onJoinRejected,
  });
  t.after(() => {
    transport.dispose();
    clearAccessToken();
  });
  transport.connect();

  async function advance(ms) {
    t.mock.timers.tick(ms);
    await setImmediate();
  }

  function handshake(accessToken) {
    const socket = sockets.at(-1);
    const sid = String(sockets.length);
    assert.ok(socket && !socket.closed);
    // Engine.IO OPEN, затем Socket.IO CONNECT и ACK на board.join.
    socket.onopen();
    socket.receive(
      `0${JSON.stringify({ sid, upgrades: [], pingInterval: 25_000, pingTimeout: 20_000 })}`,
    );
    assert.deepEqual(socket.sent, [connectPacket(accessToken)]);
    return { socket, sid };
  }

  async function open({ withSnapshot = true, accessToken, role = "owner", participants } = {}) {
    const { socket, sid } = handshake(accessToken);
    socket.receive(`40${JSON.stringify({ sid })}`);
    await setImmediate();
    socket.joinPacket = socket.sent.at(-1);
    assert.deepEqual(JSON.parse(socket.joinPacket.slice(socket.joinPacket.indexOf("["))), [
      "board.join",
      { boardId },
    ]);
    assert.equal(transport.isOpen(), false);
    if (withSnapshot) {
      socket.acknowledge(socket.joinPacket, {
        ...joinAck,
        role,
        ...(participants && { participants }),
      });
    }
    await setImmediate();
    assert.equal(transport.isOpen(), withSnapshot);
    return socket;
  }

  function rejectHandshake(code, accessToken) {
    const { socket } = handshake(accessToken);
    socket.receive(`44${JSON.stringify({ message: code, data: { code } })}`);
  }

  return {
    transport,
    sockets,
    messages,
    presence,
    onReconnect,
    onJoinRejected,
    open,
    advance,
    rejectHandshake,
  };
}

function sendAfterHeartbeatExpires(t, transport) {
  const now = Date.now();
  const clock = t.mock.method(Date, "now", () => now + 60_000);
  transport.send(patch);
  clock.mock.restore();
}

test("an expired reconnect shares HTTP refresh and joins again with the new token", async (t) => {
  const { sockets, messages, open, advance, rejectHandshake } = setup(t);
  const initial = await open();
  const refreshing = Promise.withResolvers();
  const authorize = [];
  let refreshRequests = 0;
  t.mock.method(globalThis, "fetch", (path, init) => {
    if (path === "/api/v1/auth/refresh") {
      refreshRequests++;
      return refreshing.promise;
    }
    authorize.push(new Headers(init.headers).get("Authorization"));
    return authorize.length === 1
      ? new Response(null, { status: 401 })
      : Response.json({ ok: true });
  });

  initial.receive("41");
  await setImmediate();
  await advance(250);
  rejectHandshake("expired");
  await setImmediate();
  assert.equal(refreshRequests, 1);
  const http = authRequest("/probe", {
    schema: { safeParse: (data) => ({ success: true, data }) },
  });
  await setImmediate();
  refreshing.resolve(Response.json({ accessToken: "renewed-token", expiresIn: 900 }));
  assert.deepEqual(await http, { ok: true });
  await setImmediate();

  assert.equal(refreshRequests, 1);
  assert.deepEqual(authorize, ["Bearer session-token", "Bearer renewed-token"]);
  assert.equal(sockets.length, 3);
  await open({ accessToken: "renewed-token", role: "viewer" });
  assert.deepEqual(messages, [snapshotMessage, { ...snapshotMessage, role: "viewer" }]);
});

test("reconnect can refresh again if the renewed token expired during a network outage", async (t) => {
  const { sockets, messages, onJoinRejected, advance, rejectHandshake, open } = setup(t);
  let now = Date.parse("2026-12-27T00:00:00Z");
  t.mock.method(Date, "now", () => now);
  const expiresIn = 900;
  const tokens = ["renewed-token", "recovered-token"];
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ accessToken: tokens.shift(), expiresIn }),
  );

  rejectHandshake("expired");
  await setImmediate();
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(sockets.length, 2);

  const renewed = await open({ withSnapshot: false, accessToken: "renewed-token" });
  renewed.drop();
  await advance(reconnectDelay);
  assert.equal(sockets.length, 3);
  sockets.at(-1).onerror(new Error("network unavailable"));
  now += expiresIn * 1_000 + 1;
  await advance(responseTimeout);
  assert.equal(sockets.length, 4);
  rejectHandshake("expired", "renewed-token");
  await setImmediate();

  assert.equal(fetch.mock.callCount(), 2);
  await open({ accessToken: "recovered-token" });
  assert.deepEqual(messages, [snapshotMessage]);
  assert.equal(onJoinRejected.mock.callCount(), 0);
});

test("an expired response for a freshly renewed token stops without another refresh", async (t) => {
  const { sockets, onJoinRejected, rejectHandshake, advance } = setup(t);
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ accessToken: "renewed-token", expiresIn: 900 }),
  );
  rejectHandshake("expired");
  await setImmediate();
  rejectHandshake("expired", "renewed-token");
  await advance(responseTimeout * 3);

  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(sockets.length, 2);
  assert.deepEqual(onJoinRejected.mock.calls[0].arguments, ["unauthorized"]);
});

test("a forbidden patch stops the connection without reconnecting", async (t) => {
  const { transport, sockets, onJoinRejected, onReconnect, open, advance } = setup(t);
  const wire = await open();
  assert.equal(transport.send(patch), true);
  wire.acknowledge(wire.sent.at(-1), { ok: false, reason: "forbidden" });
  await setImmediate();
  await advance(responseTimeout + reconnectDelay);
  assert.equal(wire.closed, true);
  assert.equal(transport.isOpen(), false);
  assert.deepEqual(onJoinRejected.mock.calls[0].arguments, ["edit-forbidden"]);
  assert.equal(onReconnect.mock.callCount(), 0);
  assert.equal(sockets.length, 1);
});

test("dispose during refresh discards a late reconnect without cancelling the shared refresh", async (t) => {
  const { sockets, transport, onJoinRejected, rejectHandshake, advance } = setup(t);
  const reply = Promise.withResolvers();
  const fetch = t.mock.method(globalThis, "fetch", () => reply.promise);
  rejectHandshake("expired");
  await setImmediate();
  assert.equal(fetch.mock.callCount(), 1);
  const httpRefresh = refreshSession();
  transport.dispose();
  reply.resolve(Response.json({ accessToken: "renewed-token", expiresIn: 900 }));
  assert.equal(await httpRefresh, true);
  await advance(responseTimeout);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(sockets.length, 1);
  assert.equal(onJoinRejected.mock.callCount(), 0);
});

test("logout cancels reconnect while the shared refresh is pending", async (t) => {
  const { sockets, transport, rejectHandshake, advance } = setup(t);
  const reply = Promise.withResolvers();
  const fetch = t.mock.method(globalThis, "fetch", (path) =>
    path.endsWith("/refresh") ? reply.promise : new Response(null, { status: 204 }),
  );
  rejectHandshake("expired");
  await setImmediate();
  assert.equal(fetch.mock.callCount(), 1);
  const loggingOut = logout();
  reply.resolve(Response.json({ accessToken: "late-token", expiresIn: 900 }));
  await loggingOut;
  transport.connect();
  await advance(responseTimeout);
  assert.equal(fetch.mock.callCount(), 2);
  assert.equal(getAccessToken(), null);
  assert.equal(sockets.length, 1);
});

test("logout cancels an already scheduled reconnect", async (t) => {
  const { sockets, open, advance } = setup(t);
  const initial = await open();
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  initial.receive("41");
  await setImmediate();
  await logout();
  await advance(responseTimeout);
  assert.equal(sockets.length, 1);
});

for (const status of [401, 429, 503, "offline"]) {
  test(`refresh failure ${status} does not start a reconnect loop`, async (t) => {
    const { sockets, onJoinRejected, rejectHandshake, advance } = setup(t);
    const fetch = t.mock.method(globalThis, "fetch", async () => {
      if (status === "offline") throw new TypeError("Failed to fetch");
      return new Response(null, { status });
    });
    rejectHandshake("expired");
    await advance(responseTimeout * 3);
    assert.equal(sockets.length, 1);
    assert.equal(fetch.mock.callCount(), 1);
    assert.equal(getAccessToken(), status === 401 ? null : "session-token");
    assert.deepEqual(
      onJoinRejected.mock.calls.map(({ arguments: args }) => args),
      [[status === 401 ? "unauthorized" : "refresh-failed"]],
    );
  });
}

test("unauthorized handshake stops without refreshing or reconnecting", async (t) => {
  const { sockets, onJoinRejected, rejectHandshake, advance } = setup(t);
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 401 }));
  rejectHandshake("unauthorized");
  await advance(responseTimeout);
  assert.equal(sockets.length, 1);
  assert.equal(fetch.mock.callCount(), 0);
  assert.deepEqual(onJoinRejected.mock.calls[0].arguments, ["unauthorized"]);
});

test("a refreshed connection stops when the board is no longer available", async (t) => {
  const { sockets, onJoinRejected, rejectHandshake, open, advance } = setup(t);
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ accessToken: "renewed-token", expiresIn: 900 }),
  );
  rejectHandshake("expired");
  await setImmediate();
  const renewed = await open({ withSnapshot: false, accessToken: "renewed-token" });
  renewed.acknowledge(renewed.joinPacket, { ok: false, reason: "not-found" });
  await setImmediate();
  await advance(responseTimeout);
  assert.equal(sockets.length, 2);
  assert.equal(fetch.mock.callCount(), 1);
  assert.deepEqual(onJoinRejected.mock.calls[0].arguments, ["not-found"]);
});

test("reconnect drops a patch buffered after the heartbeat expires", async (t) => {
  const { transport, messages, onReconnect, open, advance } = setup(t);
  const first = await open();

  sendAfterHeartbeatExpires(t, transport);
  await setImmediate();
  assert.equal(transport.isOpen(), false);
  assert.deepEqual(first.sent, [connectPacket(), first.joinPacket]);

  await advance(reconnectDelay);
  const second = await open();
  await advance(responseTimeout);
  assert.deepEqual(second.sent, [connectPacket(), second.joinPacket]);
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
  assert.deepEqual(wire.sent, [connectPacket(), wire.joinPacket]);
  assert.deepEqual(messages, []);

  wire.acknowledge(wire.joinPacket, joinAck);
  wire.receive(incoming);
  await setImmediate();
  assert.equal(transport.isOpen(), true);
  assert.deepEqual(messages, [snapshotMessage, { event: "patch", data: patchData }]);
});

test("presence tracks participant connections independently, including tabs of the same user", async (t) => {
  const { open, presence } = setup(t);
  const initial = { ...participant, cursor: { x: 10, y: 20 } };
  const wire = await open({ participants: [initial] });
  assert.deepEqual(presence, [[initial]]);

  wire.receiveEvent("board.presence.joined", { boardId, participant: secondTab });
  wire.receiveEvent(cursorEvent, { boardId, connectionId: secondTab.connectionId, x: -1, y: 2 });
  wire.receiveEvent("board.presence.left", { boardId, connectionId: initial.connectionId });
  wire.receiveEvent(cursorEvent, { boardId, connectionId: initial.connectionId, x: 3, y: 4 });
  await setImmediate();

  const updatedTab = { ...secondTab, cursor: { x: -1, y: 2 } };
  assert.deepEqual(presence, [
    [initial],
    [initial, secondTab],
    [initial, updatedTab],
    [updatedTab],
  ]);
});

test("presence ignores invalid events, other boards and events received before joining", async (t) => {
  const { open, presence, onReconnect } = setup(t);
  const wire = await open({ withSnapshot: false });
  wire.receiveEvent("board.presence.joined", { boardId, participant });
  await setImmediate();
  assert.deepEqual(presence, []);

  wire.acknowledge(wire.joinPacket, joinAck);
  wire.receiveEvent("board.presence.joined", { boardId: otherBoardId, participant: secondTab });
  wire.receiveEvent("board.presence.joined", { boardId, participant });
  wire.receiveEvent("board.presence.left", {
    boardId: otherBoardId,
    connectionId: participant.connectionId,
  });
  wire.receiveEvent(cursorEvent, {
    boardId: otherBoardId,
    connectionId: participant.connectionId,
    x: 1,
    y: 2,
  });
  wire.receiveEvent(cursorEvent, {
    boardId,
    connectionId: participant.connectionId,
    x: "invalid",
    y: 2,
  });
  wire.receiveEvent(cursorEvent, { boardId, connectionId: secondTab.connectionId, x: 1, y: 2 });
  await setImmediate();

  assert.deepEqual(presence, [[], [participant]]);
  assert.equal(onReconnect.mock.callCount(), 0);
});

test("reconnect clears presence and pending cursors and accepts only the new membership", async (t) => {
  const { transport, open, advance, presence } = setup(t);
  const first = await open({ participants: [participant] });
  transport.sendCursor({ x: 1, y: 2 });
  transport.sendCursor({ x: 3, y: 4 });
  first.drop();
  assert.deepEqual(presence, [[participant], []]);

  await advance(reconnectDelay);
  const second = await open({ withSnapshot: false });
  second.acknowledge(first.joinPacket, { ...joinAck, participants: [participant] });
  first.receiveEvent("board.presence.joined", { boardId, participant });
  transport.sendCursor({ x: 5, y: 6 });
  await setImmediate();
  assert.deepEqual(presence, [[participant], []]);

  second.acknowledge(second.joinPacket, { ...joinAck, participants: [secondTab] });
  first.receiveEvent("board.presence.joined", { boardId, participant });
  first.receiveEvent("board.presence.left", { boardId, connectionId: secondTab.connectionId });
  second.receiveEvent(cursorEvent, { boardId, connectionId: participant.connectionId, x: 7, y: 8 });
  await advance(50);
  assert.deepEqual(presence, [[participant], [], [secondTab]]);
  assert.deepEqual(sentCursors(first), [{ boardId, x: 1, y: 2 }]);
  assert.deepEqual(sentCursors(second), []);

  transport.sendCursor({ x: 9, y: 10 });
  assert.deepEqual(sentCursors(second), [{ boardId, x: 9, y: 10 }]);
});

test("outgoing cursors wait for join and send the latest position at most every 50 ms", async (t) => {
  const { transport, open, advance, presence } = setup(t);
  const wire = await open({ withSnapshot: false });
  transport.sendCursor({ x: 0, y: 0 });
  wire.acknowledge(wire.joinPacket, { ...joinAck, role: "viewer" });
  await advance(50);
  assert.deepEqual(sentCursors(wire), []);
  assert.deepEqual(presence, [[]]);

  transport.sendCursor({ x: 1, y: 2 });
  await advance(25);
  transport.sendCursor({ x: 3, y: 4 });
  await advance(24);
  transport.sendCursor({ x: 5, y: 6 });
  assert.deepEqual(sentCursors(wire), [{ boardId, x: 1, y: 2 }]);

  await advance(1);
  assert.deepEqual(sentCursors(wire), [
    { boardId, x: 1, y: 2 },
    { boardId, x: 5, y: 6 },
  ]);
  await advance(100);
  assert.equal(sentCursors(wire).length, 2);
});

test("volatile cursor packets are dropped under backpressure", async (t) => {
  const { transport, open, advance } = setup(t);
  const timeout = t.mock.method(Socket.prototype, "timeout");
  const wire = await open();
  const { this: socket } = timeout.mock.calls[0];
  const websocket = socket.io.engine.transport;

  websocket.writable = false;
  transport.sendCursor({ x: 1, y: 2 });
  websocket.writable = true;
  websocket.emit("drain");
  await advance(50);
  assert.deepEqual(sentCursors(wire), []);

  transport.sendCursor({ x: 3, y: 4 });
  assert.deepEqual(sentCursors(wire), [{ boardId, x: 3, y: 4 }]);
});

test("dispose clears participants and queued cursors and ignores late presence events", async (t) => {
  const { transport, open, advance, presence } = setup(t);
  const wire = await open({ participants: [participant] });
  transport.sendCursor({ x: 1, y: 2 });
  transport.sendCursor({ x: 3, y: 4 });

  transport.dispose();
  transport.sendCursor({ x: 5, y: 6 });
  wire.receiveEvent("board.presence.joined", { boardId, participant: secondTab });
  await advance(50);

  assert.deepEqual(presence, [[participant], []]);
  assert.deepEqual(sentCursors(wire), [{ boardId, x: 1, y: 2 }]);
});

test("join at capacity disconnects and can succeed after a manual reconnect", async (t) => {
  const { transport, messages, sockets, onJoinRejected, onReconnect, open, advance } = setup(t);
  const wire = await open({ withSnapshot: false });
  wire.acknowledge(wire.joinPacket, { ok: false, reason: "capacity" });
  await setImmediate();
  await advance(responseTimeout);

  assert.equal(wire.closed, true);
  assert.equal(transport.isOpen(), false);
  assert.equal(onJoinRejected.mock.callCount(), 1);
  assert.deepEqual(onJoinRejected.mock.calls[0].arguments, ["capacity"]);
  assert.equal(onReconnect.mock.callCount(), 0);
  assert.equal(sockets.length, 1);
  assert.deepEqual(messages, []);

  transport.connect();
  assert.equal(sockets.length, 2);
  await open();
  assert.deepEqual(messages, [snapshotMessage]);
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
