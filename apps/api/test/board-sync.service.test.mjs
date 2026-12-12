import assert from "node:assert/strict";
import { test } from "node:test";
import { BOARD_SYNC_MAX_ELEMENTS, BOARD_SYNC_MAX_FILES } from "@packages/contracts";
import {
  BOARD_IDLE_TTL_MS,
  BoardSyncService,
  MAX_BOARD_BYTES,
  MAX_BOARDS,
  MAX_TOTAL_BOARD_BYTES,
} from "../dist/modules/boards/board-sync.service.js";

const empty = { elements: [], files: {} };
const limit = { ok: false, reason: "limit" };
const element = {
  id: "element",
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

function change(element, baseRevision = null) {
  return { element, baseRevision };
}

function file(id, dataURL = "data:image/png;base64,AAAA") {
  return [id, { id, dataURL, mimeType: "image/png", created: 0 }];
}

test("snapshots do not allocate boards and capacity never evicts existing scenes", () => {
  const service = new BoardSyncService();
  for (let i = 0; i <= MAX_BOARDS; i++) {
    assert.deepEqual(service.getSnapshot(`read-only-${i}`), empty);
  }
  for (let i = 0; i < MAX_BOARDS; i++) {
    assert.equal(service.retainBoard(`board-${i}`), true);
    assert.equal(
      service.applyPatch(`board-${i}`, { changes: [change(element)], files: {} }).ack.ok,
      true,
    );
  }
  assert.equal(service.retainBoard("overflow"), false);
  assert.deepEqual(service.getSnapshot("overflow"), empty);
  assert.deepEqual(service.getSnapshot("board-0").elements, [{ element, revision: 1 }]);
  assert.equal(
    service.applyPatch("board-0", { changes: [change({ ...element, x: 1 }, 1)], files: {} }).ack.ok,
    true,
  );
});

test("element and file counts are bounded across multiple patches", () => {
  const service = new BoardSyncService();
  assert.equal(service.retainBoard("board"), true);
  const first = Array.from({ length: BOARD_SYNC_MAX_ELEMENTS }, (_, i) =>
    change({ ...element, id: `element-${i}`, isDeleted: true }),
  );
  assert.equal(service.applyPatch("board", { changes: first, files: {} }).ack.ok, true);
  assert.deepEqual(
    service.applyPatch("board", { changes: [change(element)], files: {} }).ack,
    limit,
  );

  const files = Object.fromEntries(
    Array.from({ length: BOARD_SYNC_MAX_FILES }, (_, i) => file(`file-${i}`)),
  );
  assert.equal(service.applyPatch("board", { changes: [], files }).ack.ok, true);
  assert.deepEqual(
    service.applyPatch("board", {
      changes: [change({ ...first[0].element, x: 1 }, 1)],
      files: Object.fromEntries([file("overflow")]),
    }).ack,
    limit,
  );
  assert.equal(service.getSnapshot("board").elements[0].revision, 1);
  assert.deepEqual(service.getSnapshot("board").files, files);
});

test("board and process byte budgets include replacements and reject patches atomically", () => {
  const service = new BoardSyncService();
  const large = { ...element, text: "я".repeat(MAX_BOARD_BYTES / 4 - 512) };
  const initial = { changes: [change(large)], files: {} };
  const updates = {
    changes: [change({ ...large, id: "second" }), change({ ...large, id: "third" })],
    files: {},
  };
  assert.equal(service.retainBoard("board"), true);
  assert.equal(service.applyPatch("board", initial).ack.ok, true);
  assert.deepEqual(service.applyPatch("board", updates).ack, limit);
  assert.deepEqual(service.getSnapshot("board").elements, [{ element: large, revision: 1 }]);

  const largeBoards = Math.floor(MAX_TOTAL_BOARD_BYTES / (MAX_BOARD_BYTES / 2));
  for (let i = 1; i < largeBoards; i++) {
    assert.equal(service.retainBoard(`board-${i}`), true);
    assert.equal(service.applyPatch(`board-${i}`, initial).ack.ok, true);
  }
  assert.equal(service.retainBoard("overflow"), true);
  assert.deepEqual(service.applyPatch("overflow", initial).ack, limit);
  assert.equal(
    service.applyPatch("board", { changes: [change(element, 1)], files: {} }).ack.ok,
    true,
  );
  assert.equal(service.applyPatch("overflow", initial).ack.ok, true);
});

test("only the last departure starts the TTL, and rejoining cancels expiry", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const service = new BoardSyncService();
  assert.equal(service.retainBoard("active"), true);
  assert.equal(service.retainBoard("active"), true);
  assert.equal(
    service.applyPatch("active", { changes: [change(element)], files: {} }).ack.ok,
    true,
  );

  service.releaseBoard("active");
  t.mock.timers.tick(BOARD_IDLE_TTL_MS * 2);
  assert.equal(service.getSnapshot("active").elements.length, 1);

  service.releaseBoard("active");
  t.mock.timers.tick(BOARD_IDLE_TTL_MS - 1);
  assert.equal(service.retainBoard("active"), true);
  t.mock.timers.tick(BOARD_IDLE_TTL_MS);
  assert.equal(service.getSnapshot("active").elements[0].revision, 1);

  for (let i = 1; i < MAX_BOARDS; i++) assert.equal(service.retainBoard(`active-${i}`), true);
  service.releaseBoard("active");
  t.mock.timers.tick(BOARD_IDLE_TTL_MS - 1);
  assert.equal(service.retainBoard("new"), false);
  t.mock.timers.tick(1);
  assert.deepEqual(service.getSnapshot("active"), empty);
  assert.equal(service.retainBoard("new"), true);
});

test("empty rooms free their slot immediately and expired rooms free their byte budget", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const service = new BoardSyncService();
  for (let i = 0; i < MAX_BOARDS * 2; i++) {
    assert.equal(service.retainBoard(`empty-${i}`), true);
    service.releaseBoard(`empty-${i}`);
  }
  const text = "x".repeat(MAX_BOARD_BYTES - 1024);
  const patch = { changes: [change({ ...element, text })], files: {} };
  const fullBoards = Math.floor(MAX_TOTAL_BOARD_BYTES / MAX_BOARD_BYTES);
  for (let i = 0; i < fullBoards; i++) {
    assert.equal(service.retainBoard(`full-${i}`), true);
    assert.equal(service.applyPatch(`full-${i}`, patch).ack.ok, true);
  }
  assert.equal(service.retainBoard("scratch"), true);
  assert.deepEqual(service.applyPatch("scratch", patch).ack, limit);
  service.releaseBoard("full-0");
  t.mock.timers.tick(BOARD_IDLE_TTL_MS);
  assert.equal(service.applyPatch("scratch", patch).ack.ok, true);
});
