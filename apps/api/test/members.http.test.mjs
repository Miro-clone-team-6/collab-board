import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { startBoardsApp } from "./boards-app.mjs";

const userId = randomUUID();
const list = `/api/v1/boards/${randomUUID()}/members`;
const item = `${list}/${randomUUID()}`;
const routes = [
  ["GET", list],
  ["PATCH", item, { role: "viewer", version: randomUUID() }],
  ["DELETE", item],
];

test("board members HTTP boundary", async (t) => {
  const { request } = await startBoardsApp(t, {
    user: { findUnique: async ({ where }) => (where.id === userId ? { id: userId } : null) },
  });

  await t.test("member routes require a valid access token", async () => {
    for (const [method, url, body] of routes) {
      assert.equal((await request(method, url, { body })).status, 401);
      assert.equal((await request(method, url, { token: "malformed", body })).status, 401);
    }
  });

  await t.test("untrusted origins cannot modify members", async () => {
    for (const [method, url, body] of routes.slice(1)) {
      const origin = "https://untrusted.example";
      assert.equal((await request(method, url, { userId, origin, body })).status, 403);
    }
  });

  await t.test("invalid UUIDs return 400", async () => {
    const boardList = "/api/v1/boards/default/members";
    for (const [method, url, field] of [
      ["GET", boardList, "id"],
      ["PATCH", `${boardList}/${randomUUID()}`, "id"],
      ["PATCH", `${list}/me`, "userId"],
      ["DELETE", `${list}/me`, "userId"],
    ]) {
      const body = method === "PATCH" ? { role: "viewer", version: randomUUID() } : undefined;
      const response = await request(method, url, { userId, body });
      assert.equal(response.status, 400, `${method} ${url}`);
      assert.equal(response.body.errors[0].path[0], field);
    }
  });

  await t.test("invalid or unexpected body fields return 400", async () => {
    const version = randomUUID();
    for (const body of [
      {},
      { role: "viewer" },
      { role: "viewer", version: "1" },
      { role: "owner", version },
      { role: "viewer", version, userId },
    ]) {
      const response = await request("PATCH", item, { userId, body });
      assert.equal(response.status, 400, JSON.stringify(body));
    }
  });

  await t.test("OpenAPI describes the member operations", async () => {
    const { body } = await request("GET", "/docs-json");
    const members = body.paths["/api/v1/boards/{id}/members"].get;
    const { patch, delete: remove } = body.paths["/api/v1/boards/{id}/members/{userId}"];
    const schema = (value) => value?.content?.["application/json"].schema;
    const reference = { $ref: "#/components/schemas/BoardMemberDto" };

    assert.deepEqual(schema(members.responses[200]), { type: "array", items: reference });
    assert.deepEqual(schema(patch.responses[200]), reference);
    assert.deepEqual(schema(patch.requestBody), {
      $ref: "#/components/schemas/UpdateBoardMemberRequestDto",
    });
    assert.ok(remove.responses[204]);
    for (const [operation, statuses] of [
      [members, [400, 401, 404]],
      [patch, [400, 401, 403, 404, 409, 503]],
      [remove, [400, 401, 403, 404, 503]],
    ]) {
      assert.deepEqual(operation.security, [{ bearer: [] }]);
      for (const code of statuses) assert.ok(operation.responses[code], `${code}`);
    }
  });
});
