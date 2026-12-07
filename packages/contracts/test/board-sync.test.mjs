import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BoardChangeSchema,
  BoardElementSchema,
  BoardFileSchema,
  BoardFilesSchema,
  BoardIdSchema,
  BoardJoinAckSchema,
  BoardJoinSchema,
  BoardLeaveAckSchema,
  BoardLeaveSchema,
  BoardPatchAckSchema,
  BoardPatchSchema,
  BoardRevisionSchema,
  BoardSnapshotSchema,
  BoardVersionedElementSchema,
} from "@packages/contracts";

const boardId = "Demo_board-42";
const element = { id: "rectangle-1", isDeleted: false };
const file = {
  id: "image-file",
  mimeType: "image/png",
  dataURL: "data:image/png;base64,AAAA",
  created: 0,
};
const entry = { element, revision: 1 };
const change = { element, baseRevision: null };
const snapshot = { elements: [entry], files: { [file.id]: file } };
const patch = { changes: [change], files: { [file.id]: file } };

test("board IDs accept allowed characters and lengths from 1 through 64", () => {
  for (const id of ["a", boardId, "a".repeat(64)]) {
    assert.equal(BoardIdSchema.parse(id), id);
    assert.deepEqual(BoardJoinSchema.parse({ boardId: id }), { boardId: id });
    assert.deepEqual(BoardLeaveSchema.parse({ boardId: id }), { boardId: id });
  }
});

test("board requests reject invalid IDs", () => {
  for (const id of ["", "a".repeat(65), "board:demo", "with spaces", "доска", "id\n", 42]) {
    assert.equal(BoardIdSchema.safeParse(id).success, false, JSON.stringify(id));
    assert.equal(BoardJoinSchema.safeParse({ boardId: id }).success, false, JSON.stringify(id));
    assert.equal(BoardLeaveSchema.safeParse({ boardId: id }).success, false, JSON.stringify(id));
  }
});

test("board elements preserve additional fields when parsed", () => {
  const rectangle = { ...element, type: "rectangle", x: 50, customData: { label: "Draft" } };
  assert.deepEqual(BoardElementSchema.parse(rectangle), rectangle);
});

test("board elements require an ID and a deletion flag", () => {
  assert.equal(BoardElementSchema.safeParse({ isDeleted: false }).success, false);
  assert.equal(BoardElementSchema.safeParse({ id: element.id }).success, false);
});

test("revisions reject negative, zero and fractional numbers", () => {
  assert.equal(BoardRevisionSchema.parse(1), 1);
  for (const revision of [-1, 0, 1.5]) {
    assert.equal(BoardRevisionSchema.safeParse(revision).success, false, String(revision));
    assert.equal(BoardVersionedElementSchema.safeParse({ element, revision }).success, false);
    assert.equal(BoardChangeSchema.safeParse({ element, baseRevision: revision }).success, false);
  }
});

test("a new element can use null as its base revision", () => {
  assert.deepEqual(BoardChangeSchema.parse(change), change);
  assert.equal(BoardVersionedElementSchema.safeParse({ element, revision: null }).success, false);
});

test("the file dictionary requires each key to match the file ID", () => {
  const files = { [file.id]: file };
  assert.deepEqual(BoardFilesSchema.parse(files), files);
  assert.equal(BoardFilesSchema.safeParse({ "different-id": file }).success, false);
});

test("board files reject an unsupported MIME type", () => {
  assert.equal(BoardFileSchema.parse(file).mimeType, "image/png");
  assert.equal(BoardFileSchema.safeParse({ ...file, mimeType: "text/plain" }).success, false);
});

test("join ACKs accept a snapshot on success or an explicit failure", () => {
  const success = { ok: true, boardId, snapshot };
  assert.deepEqual(BoardJoinAckSchema.parse(success), success);
  assert.deepEqual(BoardJoinAckSchema.parse({ ok: false }), { ok: false });
  assert.equal(BoardJoinAckSchema.safeParse({ ok: true, boardId }).success, false);
});

test("leave ACKs accept both boolean outcomes", () => {
  assert.deepEqual(BoardLeaveAckSchema.parse({ ok: true }), { ok: true });
  assert.deepEqual(BoardLeaveAckSchema.parse({ ok: false }), { ok: false });
  assert.equal(BoardLeaveAckSchema.safeParse({ ok: "false" }).success, false);
});

test("patch ACKs accept a successful patch, conflicting elements or an empty rejection", () => {
  for (const ack of [
    { ok: true, data: snapshot },
    { ok: false, elements: [entry] },
    { ok: false, elements: [] },
  ]) {
    assert.deepEqual(BoardPatchAckSchema.parse(ack), ack);
  }
  assert.equal(BoardPatchAckSchema.safeParse({ ok: true }).success, false);
  assert.equal(BoardPatchAckSchema.safeParse({ ok: false }).success, false);
});

test("snapshots require versioned elements and a file dictionary", () => {
  assert.deepEqual(BoardSnapshotSchema.parse(snapshot), snapshot);
  assert.equal(BoardSnapshotSchema.safeParse({ ...snapshot, elements: [element] }).success, false);
  assert.equal(BoardSnapshotSchema.safeParse({ ...snapshot, files: [] }).success, false);
  assert.equal(BoardSnapshotSchema.safeParse({ elements: [] }).success, false);
});

test("patches require changes with a base revision and a file dictionary", () => {
  assert.deepEqual(BoardPatchSchema.parse(patch), patch);
  assert.equal(BoardPatchSchema.safeParse({ ...patch, changes: [{ element }] }).success, false);
  assert.equal(BoardPatchSchema.safeParse({ ...patch, changes: {} }).success, false);
  assert.equal(BoardPatchSchema.safeParse({ ...patch, files: null }).success, false);
});
