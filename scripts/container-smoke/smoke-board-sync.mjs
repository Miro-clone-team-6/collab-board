import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { io } from "socket.io-client";

const timeout = 5_000;

async function signIn(webUrl) {
  const email = `smoke-${randomUUID()}@example.test`;
  const password = randomUUID();
  const username = "Smoke test";
  const registered = await fetch(new URL("/api/v1/auth/register", webUrl), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, name: username }),
    signal: AbortSignal.timeout(timeout),
  });
  assert.equal(registered.status, 201);
  const { id: userId } = await registered.json();
  assert.ok(typeof userId === "string" && userId.length > 0);

  const session = await fetch(new URL("/api/v1/auth/login", webUrl), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(timeout),
  });
  assert.equal(session.status, 200);
  const { accessToken } = await session.json();
  assert.ok(typeof accessToken === "string" && accessToken.length > 0);
  return { accessToken, userId, username };
}

export async function verifyBoardSync(webUrl) {
  const { accessToken, userId, username } = await signIn(webUrl);
  const created = await fetch(new URL("/api/v1/boards", webUrl), {
    method: "POST",
    headers: { "content-type": "application/json", Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ title: "Smoke test" }),
    signal: AbortSignal.timeout(timeout),
  });
  assert.equal(created.status, 201);
  const { id: boardId } = await created.json();
  assert.ok(typeof boardId === "string" && boardId.length > 0);

  const socketOptions = {
    path: "/board-sync",
    addTrailingSlash: false,
    transports: ["websocket"],
    autoConnect: false,
    forceNew: true,
    reconnection: false,
    timeout,
    auth: { accessToken },
  };
  const sender = io(webUrl, socketOptions);
  const peer = io(webUrl, { ...socketOptions, extraHeaders: { Origin: new URL(webUrl).origin } });
  const untrusted = io(webUrl, {
    ...socketOptions,
    extraHeaders: { Origin: "https://untrusted.example" },
  });

  function connect(socket) {
    return new Promise((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("connect_error", reject);
      socket.connect();
    });
  }

  async function join(socket) {
    await connect(socket);
    return socket.timeout(timeout).emitWithAck("board.join", { boardId });
  }

  function participant(socket) {
    return { connectionId: socket.id, userId, username };
  }

  try {
    const [senderAck, peerAck] = await Promise.all([
      join(sender),
      join(peer),
      assert.rejects(connect(untrusted), "The proxy accepted an untrusted WebSocket Origin"),
    ]);
    const expectedJoin = {
      ok: true,
      boardId,
      role: "owner",
      snapshot: { elements: [], files: {} },
    };
    const senderJoinedFirst = senderAck.participants?.length === 0;
    assert.deepEqual(senderAck, {
      ...expectedJoin,
      participants: senderJoinedFirst ? [] : [participant(peer)],
    });
    assert.deepEqual(peerAck, {
      ...expectedJoin,
      participants: senderJoinedFirst ? [participant(sender)] : [],
    });
    const element = {
      id: "smoke-element",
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
    const expected = { elements: [{ element, revision: 1 }], files: {} };
    const broadcast = once(peer, "patch", { signal: AbortSignal.timeout(timeout) });
    const [ack, [peerPatch]] = await Promise.all([
      sender.timeout(timeout).emitWithAck("patch", {
        changes: [{ element, baseRevision: null }],
        files: {},
      }),
      broadcast,
    ]);
    assert.deepEqual(ack, { ok: true, data: expected });
    assert.deepEqual(peerPatch, expected);
  } finally {
    sender.disconnect();
    peer.disconnect();
    untrusted.disconnect();
  }
}
