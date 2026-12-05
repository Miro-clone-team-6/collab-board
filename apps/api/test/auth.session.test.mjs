import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import {
  createUser,
  credentials,
  EMAIL,
  OTHER_SECRET,
  PASSWORD,
  REFRESH_TTL_MS,
  readCookie,
  startAuthApp,
  USER_ID,
} from "./auth-app.mjs";

function createPrismaStub(user) {
  const written = { sessions: [] };

  return {
    written,
    user: {
      findUnique: async ({ where }) => {
        if (user === null) return null;
        if (where.email !== undefined) return where.email === user.email ? user : null;
        return where.id === user.id ? user : null;
      },
    },
    refreshSession: {
      create: async ({ data }) => {
        written.sessions.push(data);
        return data;
      },
    },
  };
}

test("sign in", async (t) => {
  await t.test("returns an access token and sets an HttpOnly refresh cookie", async (t) => {
    const prisma = createPrismaStub(await createUser());
    const request = await startAuthApp(t, prisma);

    const { status, body, cookies } = await request("POST", "/auth/login", {
      body: credentials,
      userAgent: "node-test",
    });

    assert.equal(status, 200);
    assert.deepEqual(Object.keys(body).toSorted(), ["accessToken", "expiresIn"]);
    assert.equal(body.expiresIn, 900);

    const refresh = readCookie(cookies, "refreshToken");
    assert.match(refresh.attributes, /HttpOnly/);
    assert.match(refresh.attributes, /Path=\/api\/v1\/auth/);
    assert.match(refresh.attributes, /SameSite=Lax/);
    assert.match(refresh.attributes, /Max-Age=2592000/);
    assert.doesNotMatch(
      refresh.attributes,
      /Secure/,
      "в dev браузер не сохранит Secure-куку по http",
    );

    assert.equal(prisma.written.sessions.length, 1);
    const [session] = prisma.written.sessions;
    assert.equal(session.userId, USER_ID);
    assert.notEqual(session.tokenHash, refresh.value, "в БД не должен лежать сам токен");
    assert.equal(
      session.tokenHash,
      createHash("sha256").update(refresh.value).digest("hex"),
      "в БД лежит SHA-256 от токена из куки",
    );
    assert.equal(session.userAgent, "node-test");
    assert.ok(session.expiresAt.getTime() - Date.now() > REFRESH_TTL_MS - 60_000);
  });

  await t.test("wrong password and unknown email answer the same 401", async (t) => {
    const prisma = createPrismaStub(await createUser());
    const request = await startAuthApp(t, prisma);

    const wrongPassword = await request("POST", "/auth/login", {
      body: { email: EMAIL, password: "not-the-password" },
    });
    const unknownEmail = await request("POST", "/auth/login", {
      body: { email: "nobody@example.com", password: PASSWORD },
    });

    assert.equal(wrongPassword.status, 401);
    assert.deepEqual(wrongPassword.body, {
      statusCode: 401,
      error: "INVALID_CREDENTIALS",
      message: "Invalid email or password",
    });
    assert.deepEqual(
      unknownEmail.body,
      wrongPassword.body,
      "ответы совпадают, иначе по ним перебирают зарегистрированные адреса",
    );
    assert.deepEqual(prisma.written.sessions, [], "при отказе сессия не создаётся");
  });

  await t.test("a user migrated without a password cannot sign in", async (t) => {
    const prisma = createPrismaStub(await createUser({ passwordHash: "migrated:no-password" }));
    const request = await startAuthApp(t, prisma);

    const { status, body } = await request("POST", "/auth/login", { body: credentials });

    assert.equal(status, 401, "неразбираемый хеш — отказ входа, а не 500");
    assert.equal(body.error, "INVALID_CREDENTIALS");
    assert.deepEqual(prisma.written.sessions, []);
  });
});

test("current user", async (t) => {
  await t.test("a token from sign in returns the user without the password hash", async (t) => {
    const request = await startAuthApp(t, createPrismaStub(await createUser()));

    const { body: session } = await request("POST", "/auth/login", { body: credentials });
    const { status, body } = await request("GET", "/auth/me", { token: session.accessToken });

    assert.equal(status, 200);
    assert.deepEqual(body, {
      id: USER_ID,
      email: EMAIL,
      name: "Аня",
      avatarUrl: null,
      createdAt: "2026-12-02T10:00:00.000Z",
    });
  });

  await t.test("a missing or malformed token answers 401", async (t) => {
    const request = await startAuthApp(t, createPrismaStub(await createUser()));

    assert.equal((await request("GET", "/auth/me")).status, 401);
    assert.equal((await request("GET", "/auth/me", { token: "not-a-token" })).status, 401);
  });

  await t.test("a token signed with another secret answers 401", async (t) => {
    const request = await startAuthApp(t, createPrismaStub(await createUser()));
    const { body: session } = await request("POST", "/auth/login", { body: credentials });

    const foreign = await startAuthApp(t, createPrismaStub(await createUser()), {
      secret: OTHER_SECRET,
    });
    assert.equal((await foreign("GET", "/auth/me", { token: session.accessToken })).status, 401);
  });

  await t.test("a token for a deleted user answers 401", async (t) => {
    const request = await startAuthApp(t, createPrismaStub(await createUser()));
    const { body: session } = await request("POST", "/auth/login", { body: credentials });

    // Подпись ещё верна, но пользователя в БД больше нет.
    const gone = await startAuthApp(t, createPrismaStub(null));
    assert.equal((await gone("GET", "/auth/me", { token: session.accessToken })).status, 401);
  });
});
