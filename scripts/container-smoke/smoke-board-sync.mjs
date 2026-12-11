import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { io } from "socket.io-client";

const timeout = 5_000;

export async function verifyBoardSync(webUrl) {
  const boardId = `smoke-${randomUUID()}`;
  const socketOptions = {
    path: "/board-sync",
    addTrailingSlash: false,
    transports: ["websocket"],
    autoConnect: false,
    forceNew: true,
    reconnection: false,
    timeout,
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
    const ack = await socket.timeout(timeout).emitWithAck("board.join", { boardId });
    assert.deepEqual(ack, { ok: true, boardId, snapshot: { elements: [], files: {} } });
  }

  try {
    await Promise.all([
      join(sender),
      join(peer),
      assert.rejects(connect(untrusted), "The proxy accepted an untrusted WebSocket Origin"),
    ]);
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
