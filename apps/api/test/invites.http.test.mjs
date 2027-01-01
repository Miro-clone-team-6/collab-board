import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { OTHER_SECRET } from "./auth-app.mjs";
import { startBoardsApp } from "./boards-app.mjs";

const userId = randomUUID();
const boardId = randomUUID();
const create = `/api/v1/boards/${boardId}/invites`;
const accept = "/api/v1/invites/accept";
const routes = [
  [create, { role: "editor" }],
  [accept, { token: "secret" }],
];

test("board invites HTTP boundary", async (t) => {
  const { jwt, request } = await startBoardsApp(t, {
    user: { findUnique: async ({ where }) => (where.id === userId ? { id: userId } : null) },
  });

  await t.test("invite routes require a valid access token for an existing user", async () => {
    for (const [url, body] of routes) {
      assert.equal((await request("POST", url, { body })).status, 401);
      for (const token of [
        "malformed",
        jwt.sign({ sub: userId }, { secret: OTHER_SECRET }),
        jwt.sign({ sub: userId }, { expiresIn: -1 }),
        jwt.sign({ sub: randomUUID() }),
      ]) {
        assert.equal((await request("POST", url, { token, body })).status, 401);
      }
    }
  });

  await t.test("untrusted origins cannot create or accept invites", async () => {
    for (const [url, body] of routes) {
      const response = await request("POST", url, {
        userId,
        body,
        origin: "https://untrusted.example",
      });
      assert.equal(response.status, 403);
    }
  });

  await t.test("an invalid board UUID returns 400", async () => {
    const response = await request("POST", "/api/v1/boards/default/invites", {
      userId,
      body: { role: "editor" },
    });
    assert.equal(response.status, 400);
    assert.equal(response.body.errors[0].path[0], "id");
  });

  await t.test("invalid or unexpected body fields return 400", async () => {
    for (const [url, bodies] of [
      [
        create,
        [
          {},
          { role: "owner" },
          { role: "editor", expiresInDays: 2 },
          { role: "editor", expiresInDays: "7" },
          { role: "editor", boardId },
        ],
      ],
      [accept, [{}, { token: "" }, { token: "a".repeat(201) }, { token: "a", role: "editor" }]],
    ]) {
      for (const body of bodies) {
        const response = await request("POST", url, { userId, body });
        assert.equal(response.status, 400, JSON.stringify(body));
      }
    }
  });

  await t.test("OpenAPI lists both invite routes with bearer auth", async () => {
    const { status, body } = await request("GET", "/docs-json");
    assert.equal(status, 200);
    for (const path of ["/api/v1/boards/{id}/invites", "/api/v1/invites/accept"]) {
      assert.deepEqual(body.paths[path]?.post.security, [{ bearer: [] }]);
    }
  });

  await t.test("OpenAPI describes invite bodies, success responses and errors", async () => {
    const { body } = await request("GET", "/docs-json");
    const created = body.paths["/api/v1/boards/{id}/invites"].post;
    const accepted = body.paths["/api/v1/invites/accept"].post;
    const schema = (value) => value?.content?.["application/json"].schema.$ref;
    const ref = (name) => `#/components/schemas/${name}`;

    assert.equal(schema(created.requestBody), ref("CreateBoardInviteRequestDto"));
    assert.equal(schema(accepted.requestBody), ref("AcceptBoardInviteRequestDto"));
    assert.equal(schema(created.responses[201]), ref("CreatedBoardInviteDto"));
    assert.equal(schema(accepted.responses[200]), ref("BoardCardDto"));
    assert.equal(accepted.responses[201], undefined);
    for (const [operation, statuses] of [
      [created, [400, 401, 403, 404, 503]],
      [accepted, [400, 401, 403, 404, 503]],
    ]) {
      for (const code of statuses) assert.ok(operation.responses[code], `${code}`);
    }
  });

  const item = `${create}/${randomUUID()}`;
  const ownerRoutes = [
    ["GET", create],
    ["DELETE", item],
  ];

  await t.test("listing and revoking require a valid access token", async () => {
    for (const [method, url] of ownerRoutes) {
      assert.equal((await request(method, url)).status, 401);
      assert.equal((await request(method, url, { token: "malformed" })).status, 401);
    }
  });

  await t.test("untrusted origins cannot revoke invites", async () => {
    const response = await request("DELETE", item, {
      userId,
      origin: "https://untrusted.example",
    });
    assert.equal(response.status, 403);
  });

  await t.test("listing and revoking reject invalid UUIDs", async () => {
    for (const [method, url, field] of [
      ["GET", "/api/v1/boards/default/invites", "id"],
      ["DELETE", `/api/v1/boards/default/invites/${randomUUID()}`, "id"],
      ["DELETE", `${create}/default`, "inviteId"],
    ]) {
      const response = await request(method, url, { userId });
      assert.equal(response.status, 400, url);
      assert.equal(response.body.errors[0].path[0], field);
    }
  });

  await t.test("OpenAPI describes the list and revoke operations", async () => {
    const { body } = await request("GET", "/docs-json");
    const list = body.paths["/api/v1/boards/{id}/invites"].get;
    const revoke = body.paths["/api/v1/boards/{id}/invites/{inviteId}"].delete;
    assert.deepEqual(list.responses[200]?.content?.["application/json"].schema, {
      type: "array",
      items: { $ref: "#/components/schemas/BoardInviteDto" },
    });
    assert.ok(revoke.responses[204]);
    for (const [operation, statuses] of [
      [list, [400, 401, 403, 404]],
      [revoke, [400, 401, 403, 404, 503]],
    ]) {
      assert.deepEqual(operation.security, [{ bearer: [] }]);
      for (const code of statuses) assert.ok(operation.responses[code], `${code}`);
    }
  });
});

test("accepting invites is rate limited", async (t) => {
  const { request } = await startBoardsApp(
    t,
    { user: { findUnique: async () => ({ id: userId }) } },
    { rateLimit: true },
  );

  // Тело не проходит проверку, но попытка все равно считается.
  for (let attempt = 1; attempt <= 10; attempt++) {
    assert.equal((await request("POST", accept, { userId, body: {} })).status, 400, `${attempt}`);
  }
  assert.equal((await request("POST", accept, { userId, body: {} })).status, 429);

  const { body } = await request("GET", "/docs-json");
  assert.ok(body.paths["/api/v1/invites/accept"].post.responses[429]);
});
