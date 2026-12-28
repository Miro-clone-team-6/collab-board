import assert from "node:assert/strict";
import { test } from "node:test";
import { BoardListQuerySchema } from "@packages/contracts";
import {
  decodeBoardListCursor,
  encodeBoardListCursor,
} from "../dist/modules/boards/board-list-cursor.js";

const query = BoardListQuerySchema.parse({});
const cursor = {
  id: "0f1d2c3b-4a59-4687-9c0d-1e2f3a4b5c6d",
  value: "2026-12-16T12:00:00.000Z",
};

function encodePayload(payload) {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

test("board list cursor round-trips a matching page position", () => {
  const encoded = encodeBoardListCursor(query, cursor);
  assert.deepEqual(decodeBoardListCursor(query, encoded), cursor);
});

test("board list cursor rejects a broken payload or a foreign filter key", () => {
  const encoded = encodeBoardListCursor(query, cursor);
  for (const value of [
    "%%%",
    encodePayload({ key: "other", id: cursor.id, value: cursor.value }),
    encodePayload({
      key: JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")).key,
      id: "not-a-uuid",
      value: cursor.value,
    }),
    encodePayload({
      key: JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")).key,
      id: cursor.id,
      value: "not-a-date",
    }),
  ]) {
    assert.throws(() => decodeBoardListCursor(query, value), { status: 400 });
  }
  assert.throws(() => decodeBoardListCursor(BoardListQuerySchema.parse({ q: "other" }), encoded), {
    status: 400,
  });
});
