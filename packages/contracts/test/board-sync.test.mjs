import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BOARD_SYNC_MAX_FILE_LENGTH,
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
  BoardPatchBroadcastSchema,
  BoardPatchSchema,
  BoardPresenceCursorBroadcastSchema,
  BoardPresenceCursorSchema,
  BoardPresenceJoinedSchema,
  BoardPresenceLeftSchema,
  BoardPresenceParticipantSchema,
  BoardRevisionSchema,
  BoardSnapshotSchema,
  BoardSyncAuthSchema,
  BoardSyncConnectErrorSchema,
  BoardVersionedElementSchema,
} from "@packages/contracts";

const boardId = "ac000000-0000-4000-8000-000000000042";
const element = {
  id: "rectangle-1",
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
const participant = {
  connectionId: "socket-tab-1",
  userId: "ac000000-0000-4000-8000-000000000043",
  username: "Аня",
};
const cursor = { x: -2.5, y: 0 };

test("board sync authentication requires a non-empty access token string", () => {
  const auth = { accessToken: "signed-token" };
  assert.deepEqual(BoardSyncAuthSchema.parse(auth), auth);
  for (const invalid of [{}, { accessToken: "" }, { accessToken: 42 }]) {
    assert.equal(BoardSyncAuthSchema.safeParse(invalid).success, false);
  }
});

test("board sync connection errors carry a public code", () => {
  for (const code of ["unauthorized", "expired", "internal"]) {
    assert.deepEqual(BoardSyncConnectErrorSchema.parse({ code }), { code });
  }
  assert.equal(BoardSyncConnectErrorSchema.safeParse({ code: "invalid signature" }).success, false);
});

test("board IDs use the same normalized UUID for join and leave", () => {
  for (const id of [boardId, boardId.toUpperCase()]) {
    assert.equal(BoardIdSchema.parse(id), boardId);
    assert.deepEqual(BoardJoinSchema.parse({ boardId: id }), { boardId });
    assert.deepEqual(BoardLeaveSchema.parse({ boardId: id }), { boardId });
  }
});

test("board requests reject invalid IDs", () => {
  for (const id of [
    "",
    "a".repeat(65),
    "default",
    "board:demo",
    "with spaces",
    "доска",
    "id\n",
    42,
  ]) {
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

test("join ACKs accept a legacy success without participants or an explicit failure", () => {
  const success = { ok: true, boardId, role: "viewer", snapshot };
  assert.deepEqual(BoardJoinAckSchema.parse(success), success);
  for (const reason of ["invalid", "busy", "not-found", "capacity", "internal"]) {
    assert.deepEqual(BoardJoinAckSchema.parse({ ok: false, reason }), { ok: false, reason });
  }
  assert.equal(BoardJoinAckSchema.safeParse({ ok: false }).success, false);
  assert.equal(BoardJoinAckSchema.safeParse({ ok: true, boardId }).success, false);
  assert.equal(BoardJoinAckSchema.safeParse({ ok: true, boardId, snapshot }).success, false);
});

test("join ACKs accept a presence list alongside the scene", () => {
  const ack = { ok: true, boardId, role: "viewer", snapshot };
  for (const participants of [
    [],
    [participant, { ...participant, connectionId: "socket-tab-2", cursor }],
  ]) {
    const result = { ...ack, participants };
    assert.deepEqual(BoardJoinAckSchema.parse(result), result);
  }
  for (const participants of [null, {}, [{ ...participant, connectionId: "" }]]) {
    assert.equal(BoardJoinAckSchema.safeParse({ ...ack, participants }).success, false);
  }
});

test("presence participants require a connection ID, user UUID and non-blank username", () => {
  assert.deepEqual(BoardPresenceParticipantSchema.parse(participant), participant);
  for (const invalid of [
    { ...participant, connectionId: "" },
    { ...participant, userId: "socket-tab-1" },
    { ...participant, username: "   " },
  ]) {
    assert.equal(BoardPresenceParticipantSchema.safeParse(invalid).success, false);
  }
});

test("presence membership events identify a board and connection", () => {
  const joined = { boardId, participant };
  const left = { boardId, connectionId: participant.connectionId };
  assert.deepEqual(
    BoardPresenceJoinedSchema.parse({ ...joined, boardId: boardId.toUpperCase() }),
    joined,
  );
  assert.deepEqual(BoardPresenceLeftSchema.parse(left), left);
  assert.equal(BoardPresenceJoinedSchema.safeParse({ boardId }).success, false);
  assert.equal(
    BoardPresenceJoinedSchema.safeParse({ ...joined, boardId: "invalid" }).success,
    false,
  );
  assert.equal(BoardPresenceLeftSchema.safeParse({ ...left, connectionId: "" }).success, false);
});

test("presence cursor requests carry scene coordinates and broadcasts identify the connection", () => {
  const request = { boardId, ...cursor };
  const broadcast = { ...request, connectionId: participant.connectionId };
  assert.deepEqual(BoardPresenceCursorSchema.parse(request), request);
  assert.deepEqual(BoardPresenceCursorBroadcastSchema.parse(broadcast), broadcast);
  assert.equal(BoardPresenceCursorSchema.safeParse(broadcast).success, false);
  assert.equal(BoardPresenceCursorBroadcastSchema.safeParse(request).success, false);
  assert.equal(
    BoardPresenceCursorSchema.safeParse({ ...request, boardId: "invalid" }).success,
    false,
  );
});

test("presence rejects missing, non-numeric and non-finite cursor coordinates", () => {
  for (const value of [undefined, null, "1", NaN, Infinity, -Infinity]) {
    for (const position of [
      { ...cursor, x: value },
      { ...cursor, y: value },
    ]) {
      assert.equal(
        BoardPresenceParticipantSchema.safeParse({ ...participant, cursor: position }).success,
        false,
      );
      assert.equal(BoardPresenceCursorSchema.safeParse({ boardId, ...position }).success, false);
      const broadcast = { boardId, connectionId: participant.connectionId, ...position };
      assert.equal(BoardPresenceCursorBroadcastSchema.safeParse(broadcast).success, false);
    }
  }
});

test("leave ACKs accept both boolean outcomes", () => {
  assert.deepEqual(BoardLeaveAckSchema.parse({ ok: true }), { ok: true });
  assert.deepEqual(BoardLeaveAckSchema.parse({ ok: false }), { ok: false });
  assert.equal(BoardLeaveAckSchema.safeParse({ ok: "false" }).success, false);
});

test("patch ACKs separate success, revision conflicts and other failures", () => {
  for (const ack of [
    { ok: true, data: snapshot },
    { ok: false, reason: "conflict", elements: [entry] },
    { ok: false, reason: "conflict", elements: [] },
    { ok: false, reason: "invalid" },
    { ok: false, reason: "limit" },
    { ok: false, reason: "forbidden" },
    { ok: false, reason: "busy" },
    { ok: false, reason: "file-conflict", files: snapshot.files },
    { ok: false, reason: "not-joined" },
    { ok: false, reason: "internal" },
  ]) {
    assert.deepEqual(BoardPatchAckSchema.parse(ack), ack);
  }
  assert.equal(BoardPatchAckSchema.safeParse({ ok: true }).success, false);
  assert.equal(BoardPatchAckSchema.safeParse({ ok: false }).success, false);
  assert.equal(BoardPatchAckSchema.safeParse({ ok: false, elements: [] }).success, false);
  assert.equal(BoardPatchAckSchema.safeParse({ ok: false, reason: "conflict" }).success, false);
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

test("file-only patches work, empty and duplicate changes fail", () => {
  assert.deepEqual(BoardPatchSchema.parse({ changes: [], files: patch.files }), {
    changes: [],
    files: patch.files,
  });
  assert.equal(BoardPatchSchema.safeParse({ changes: [], files: {} }).success, false);
  assert.equal(BoardPatchSchema.safeParse({ ...patch, changes: [change, change] }).success, false);
  assert.equal(BoardPatchBroadcastSchema.safeParse({ elements: [], files: {} }).success, false);
  assert.equal(
    BoardPatchBroadcastSchema.safeParse({ elements: [], files: patch.files }).success,
    true,
  );
});

test("element IDs and known numeric fields are validated", () => {
  for (const fields of [
    { id: "" },
    { id: " " },
    { x: Infinity },
    { x: "0" },
    { height: -1 },
    { version: 1.5 },
    { versionNonce: NaN },
    { updated: -1 },
    { boundElements: [{ id: "", type: "text" }] },
  ]) {
    assert.equal(BoardElementSchema.safeParse({ ...element, ...fields }).success, false);
  }
  assert.equal(
    BoardElementSchema.safeParse({ ...element, x: -0.5, versionNonce: -1 }).success,
    true,
  );
});

test("files require matching base64 data URLs and nonnegative integer metadata", () => {
  for (const fields of [
    { id: "" },
    { dataURL: "https://example.com/image.png" },
    { dataURL: "data:" },
    { dataURL: "data:image/svg+xml;base64,AAAA" },
    { dataURL: "data:image/png;base64,AA?=" },
    { dataURL: "data:image/png;base64,AAA\n" },
    { dataURL: "data:image/png;base64," },
    { created: -1 },
    { created: 1.5 },
    { lastRetrieved: Infinity },
    { version: -1 },
  ]) {
    assert.equal(BoardFileSchema.safeParse({ ...file, ...fields }).success, false);
  }
  assert.equal(
    BoardFileSchema.safeParse({
      ...file,
      mimeType: "image/svg+xml",
      dataURL: "data:image/svg+xml;base64,PHN2Zy8+",
    }).success,
    true,
  );
});

test("the encoded size of an individual file is bounded", () => {
  const prefix = "data:image/png;base64,";
  const blocks = Math.floor((BOARD_SYNC_MAX_FILE_LENGTH - prefix.length) / 4);
  const dataURL = prefix + "AAAA".repeat(blocks);
  assert.equal(BoardFileSchema.safeParse({ ...file, dataURL }).success, true);
  assert.equal(BoardFileSchema.safeParse({ ...file, dataURL: `${dataURL}AAAA` }).success, false);
});

test("critical renderer fields are required for live elements of each supported type", () => {
  const cases = [
    [
      "line",
      {
        points: [
          [0, 0],
          [1, 1],
        ],
      },
    ],
    [
      "arrow",
      {
        points: [
          [0, 0],
          [1, 1],
        ],
      },
    ],
    ["freedraw", { points: [[0, 0]], pressures: [0.5] }],
    ["text", { text: "note", fontFamily: 5, fontSize: 20, lineHeight: 1.25 }],
    ["image", { scale: [1, 1], fileId: file.id }],
  ];
  for (const [type, fields] of cases) {
    assert.equal(BoardElementSchema.safeParse({ ...element, type }).success, false);
    assert.equal(BoardElementSchema.safeParse({ ...element, type, ...fields }).success, true);
  }
  assert.equal(BoardElementSchema.safeParse({ ...element, groupIds: undefined }).success, false);
});

test("extra element data is bounded by both depth and value count", () => {
  const deep = JSON.parse(`${"[".repeat(3500)}0${"]".repeat(3500)}`);
  const wide = Array.from({ length: 65_536 }, () => 0);
  for (const extra of [deep, wide]) {
    assert.equal(
      BoardElementSchema.safeParse({ ...element, customData: { extra } }).success,
      false,
    );
  }
  assert.equal(
    BoardElementSchema.safeParse({ ...element, customData: { tags: ["keep"] } }).success,
    true,
  );
});
