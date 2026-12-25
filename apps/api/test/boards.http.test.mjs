import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { BoardsService } from "../dist/modules/boards/boards.service.js";
import { OTHER_SECRET } from "./auth-app.mjs";
import { startBoardsApp } from "./boards-app.mjs";

const path = "/api/v1/boards";
const userId = randomUUID();
const card = {
  id: randomUUID(),
  title: "Test",
  updatedAt: new Date().toISOString(),
  role: "owner",
};
const item = `${path}/${card.id}`;
const copyPath = `${item}/copy`;
const routes = [
  ["GET", path],
  ["POST", path],
  ["GET", item],
  ["PATCH", item],
  ["DELETE", item],
  ["POST", copyPath],
];

test("boards HTTP boundary", async (t) => {
  const { app, jwt, request } = await startBoardsApp(t, {
    user: { findUnique: async ({ where }) => (where.id === userId ? { id: userId } : null) },
  });

  await t.test("all routes require a valid access token for an existing user", async () => {
    for (const [method, url] of routes) {
      assert.equal((await request(method, url)).status, 401);
    }
    for (const token of [
      "malformed",
      jwt.sign({ sub: userId }, { secret: OTHER_SECRET }),
      jwt.sign({ sub: userId }, { expiresIn: -1 }),
      jwt.sign({ sub: randomUUID() }),
    ]) {
      assert.equal((await request("GET", path, { token })).status, 401);
    }
  });

  await t.test("untrusted origins cannot modify boards", async () => {
    for (const [method, url] of routes) {
      if (method === "GET") continue;
      const response = await request(method, url, { userId, origin: "https://untrusted.example" });
      assert.equal(response.status, 403);
    }
  });

  await t.test("invalid UUIDs and invalid or unexpected body fields return 400", async () => {
    for (const method of ["GET", "PATCH", "DELETE"]) {
      const response = await request(method, `${path}/default`, {
        userId,
        body: method === "PATCH" ? { title: "OK" } : undefined,
      });
      assert.equal(response.status, 400);
      assert.equal(response.body.errors[0].path[0], "id");
    }
    assert.equal((await request("POST", `${path}/default/copy`, { userId, body: {} })).status, 400);
    for (const query of ["limit=0", "limit=51", "scope=mine", "unknown=1"]) {
      assert.equal((await request("GET", `${path}?${query}`, { userId })).status, 400);
    }
    for (const [method, url] of [
      ["POST", path],
      ["PATCH", item],
    ]) {
      for (const body of [
        {},
        { title: "   " },
        { title: "a".repeat(121) },
        { title: "A\u0000B" },
        { title: "A\uD800B" },
        { title: "A\uDC00B" },
        { title: "OK", ownerId: userId },
        { title: "OK", role: "editor" },
      ]) {
        const response = await request(method, url, { userId, body });
        assert.equal(response.status, 400);
        assert.ok(response.body.errors.length > 0);
      }
    }
    for (const body of [{ title: "   " }, { title: "OK", ownerId: userId }]) {
      const response = await request("POST", copyPath, { userId, body });
      assert.equal(response.status, 400);
      assert.ok(response.body.errors.length > 0);
    }
  });

  await t.test("response DTOs strip private fields even if a service returns them", async (t) => {
    const boards = app.get(BoardsService);
    const internal = {
      ...card,
      ownerId: userId,
      members: [],
      deletedAt: null,
      deletedById: null,
      invites: [],
    };
    t.mock.method(boards, "list", async () => ({ items: [internal], nextCursor: null }));
    for (const name of ["create", "getById", "rename", "copy"]) {
      t.mock.method(boards, name, async () => internal);
    }
    for (const [method, url] of routes) {
      if (method === "DELETE") continue;
      const body = method === "GET" ? undefined : { title: card.title };
      const response = await request(method, url, { userId, body });
      assert.equal(response.status, method === "POST" ? 201 : 200);
      assert.deepEqual(
        response.body,
        method === "GET" && url === path ? { items: [card], nextCursor: null } : card,
      );
    }
  });

  await t.test(
    "OpenAPI describes bearer auth, UUIDs, request bodies, board pages and empty 204",
    async () => {
      const { status, body } = await request("GET", "/docs-json");
      assert.equal(status, 200);
      const collection = body.paths[path];
      const one = body.paths[`${path}/{id}`];
      const copy = body.paths[`${path}/{id}/copy`];
      const reference = { $ref: "#/components/schemas/BoardCardDto" };
      const schema = (response) => response.content["application/json"].schema;
      assert.deepEqual(schema(collection.get.responses[200]), {
        $ref: "#/components/schemas/BoardListResponseDto",
      });
      assert.deepEqual(schema(collection.post.responses[201]), reference);
      assert.deepEqual(schema(one.get.responses[200]), reference);
      assert.deepEqual(schema(one.patch.responses[200]), reference);
      assert.deepEqual(schema(copy.post.responses[201]), reference);
      assert.ok(one.delete.responses[204]);
      assert.equal(one.delete.responses[204].content, undefined);
      assert.deepEqual(schema(collection.post.requestBody), {
        $ref: "#/components/schemas/CreateBoardRequestDto",
      });
      assert.deepEqual(schema(one.patch.requestBody), {
        $ref: "#/components/schemas/RenameBoardRequestDto",
      });
      assert.ok(collection.get.parameters.some((parameter) => parameter.name === "limit"));
      assert.ok(collection.get.responses[400]);
      for (const operation of Object.values(one)) {
        assert.equal(operation.parameters.length, 1);
        const [id] = operation.parameters;
        assert.equal(id.name, "id");
        assert.equal(id.in, "path");
        assert.equal(id.required, true);
        assert.equal(id.schema.format, "uuid");
        assert.ok(operation.responses[400] && operation.responses[404]);
      }
      for (const operation of [...Object.values(collection), ...Object.values(one), copy.post]) {
        assert.deepEqual(operation.security, [{ bearer: [] }]);
        assert.ok(operation.responses[401]);
      }
      for (const operation of [collection.post, one.patch, one.delete, copy.post])
        assert.ok(operation.responses[403]);
      assert.ok(one.patch.responses[503] && one.delete.responses[503]);
    },
  );
});
