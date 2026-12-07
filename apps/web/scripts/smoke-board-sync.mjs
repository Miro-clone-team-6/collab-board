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
  const peer = io(webUrl, socketOptions);

  async function join(socket) {
    await new Promise((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("connect_error", reject);
      socket.connect();
    });
    const ack = await socket.timeout(timeout).emitWithAck("board.join", { boardId });
    assert.deepEqual(ack, { ok: true, boardId, snapshot: { elements: [], files: {} } });
  }

  try {
    await Promise.all([join(sender), join(peer)]);
    const element = { id: "smoke-element", isDeleted: false };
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
  }
}
