import assert from "node:assert/strict";
import { test } from "node:test";
import { ALLOWED_ORIGIN, createUser, credentials, readCookie, startAuthApp } from "./auth-app.mjs";

const COOKIE = "refreshToken";

function createPrismaStub(user) {
  return {
    user: {
      findUnique: async ({ where }) => {
        if (where.email !== undefined) return where.email === user.email ? user : null;
        return where.id === user.id ? user : null;
      },
    },
    refreshSession: {
      create: async ({ data }) => ({ revokedAt: null, replacedByTokenHash: null, ...data }),
      updateMany: async () => ({ count: 0 }),
      findUnique: async () => null,
    },
  };
}

test("request limits", async (t) => {
  await t.test("sign in stops answering after ten attempts a minute", async (t) => {
    const request = await startAuthApp(t, createPrismaStub(await createUser()));
    const wrong = { body: { email: credentials.email, password: "not-the-password" } };

    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const { status } = await request("POST", "/auth/login", wrong);
      assert.equal(status, 401, `попытка ${attempt} ещё в пределах лимита`);
    }

    const blocked = await request("POST", "/auth/login", wrong);

    // Перебор пароля и поток запросов, каждый из которых считает Argon2id
    // на 19 МиБ, упираются в один и тот же предел.
    assert.equal(blocked.status, 429);
  });

  await t.test("every endpoint is counted on its own", async (t) => {
    const request = await startAuthApp(t, createPrismaStub(await createUser()), {
      throttle: { ttl: 60_000, limit: 2 },
    });

    await request("POST", "/auth/login", { body: credentials });
    assert.equal((await request("GET", "/auth/me")).status, 401, "свой счётчик, не вход");

    // Остальные эндпоинты модуля закрыты тем же guard'ом, просто без
    // отдельного @Throttle.
    const cookie = `${COOKIE}=unknown-token`;
    assert.equal((await request("POST", "/auth/refresh", { cookie })).status, 401);
    assert.equal((await request("POST", "/auth/refresh", { cookie })).status, 401);
    assert.equal((await request("POST", "/auth/refresh", { cookie })).status, 429);
  });
});

test("refresh cookie attributes", async (t) => {
  await t.test("a same-site front end gets SameSite=Lax without Secure", async (t) => {
    const request = await startAuthApp(t, createPrismaStub(await createUser()));

    const { cookies } = await request("POST", "/auth/login", { body: credentials });
    const { attributes } = readCookie(cookies, COOKIE);

    assert.match(attributes, /SameSite=Lax/);
    assert.doesNotMatch(attributes, /Secure/, "в dev браузер не сохранит Secure-куку по http");
  });

  await t.test("a cross-site front end gets SameSite=None with Secure", async (t) => {
    const request = await startAuthApp(t, createPrismaStub(await createUser()), {
      crossSite: true,
    });

    const { cookies } = await request("POST", "/auth/login", { body: credentials });
    const { attributes } = readCookie(cookies, COOKIE);

    // Lax не уходит на кросс-сайтовый POST, поэтому фронту на другом сайте
    // нужен None; без Secure браузер такую куку не примет.
    assert.match(attributes, /SameSite=None/);
    assert.match(attributes, /Secure/);
  });
});

test("trusted origin", async (t) => {
  await t.test("refresh and logout refuse a foreign origin", async (t) => {
    const request = await startAuthApp(t, createPrismaStub(await createUser()));
    const evil = { origin: "https://evil.example", cookie: `${COOKIE}=stolen` };

    assert.equal((await request("POST", "/auth/refresh", evil)).status, 403);
    assert.equal((await request("POST", "/auth/logout", evil)).status, 403);
  });

  await t.test("the allowed origin, our own origin and no origin pass", async (t) => {
    const request = await startAuthApp(t, createPrismaStub(await createUser()));
    const cookie = `${COOKIE}=unknown-token`;

    for (const origin of [ALLOWED_ORIGIN, request.origin, undefined]) {
      const { status } = await request("POST", "/auth/refresh", { cookie, origin });
      assert.equal(status, 401, `origin ${origin ?? "отсутствует"} проходит guard`);
    }
  });
});
