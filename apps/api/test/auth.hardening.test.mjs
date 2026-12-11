import assert from "node:assert/strict";
import { test } from "node:test";
import { Controller, Get, Post } from "@nestjs/common";
import { Public } from "../dist/modules/auth/decorators/public.decorator.js";
import {
  ALLOWED_ORIGIN,
  createUser,
  credentials,
  findCookie,
  readCookie,
  startAuthApp,
} from "./auth-app.mjs";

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

    assert.equal(blocked.status, 429);
  });

  await t.test("every endpoint is counted on its own", async (t) => {
    const request = await startAuthApp(t, createPrismaStub(await createUser()), {
      throttle: { ttl: 60_000, limit: 2 },
    });

    await request("POST", "/auth/login", { body: credentials });
    assert.equal((await request("GET", "/auth/me")).status, 401, "свой счётчик, не вход");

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

  await t.test("sign in and registration refuse a foreign origin before any work", async (t) => {
    const prisma = createPrismaStub(await createUser());
    const request = await startAuthApp(t, prisma);
    const evil = { origin: "https://evil.example", body: credentials };

    const login = await request("POST", "/auth/login", evil);
    assert.equal(login.status, 403, "чужая страница не открывает браузеру чужую сессию");
    assert.equal(findCookie(login.cookies, COOKIE), undefined, "кука не выставлена");

    const register = await request("POST", "/auth/register", {
      ...evil,
      body: { email: "new@example.com", name: "Новый", password: "correct-horse-battery" },
    });
    assert.equal(register.status, 403);
  });

  await t.test("Origin: null is not trusted", async (t) => {
    const request = await startAuthApp(t, createPrismaStub(await createUser()));

    const { status } = await request("POST", "/auth/login", { origin: "null", body: credentials });

    assert.equal(status, 403);
  });

  await t.test("without Origin the browser's Sec-Fetch-Site decides", async (t) => {
    const request = await startAuthApp(t, createPrismaStub(await createUser()));
    const attempt = (site) =>
      request("POST", "/auth/login", {
        body: credentials,
        headers: site === undefined ? {} : { "sec-fetch-site": site },
      });

    assert.equal((await attempt("cross-site")).status, 403);
    assert.equal((await attempt("same-site")).status, 403);
    assert.equal((await attempt("same-origin")).status, 200);
    assert.equal((await attempt("none")).status, 200);
    assert.equal(
      (await attempt(undefined)).status,
      200,
      "не браузер: ни Origin, ни Sec-Fetch-Site",
    );
  });

  await t.test("a trusted front end on another site passes despite cross-site", async (t) => {
    const request = await startAuthApp(t, createPrismaStub(await createUser()), {
      crossSite: true,
    });

    const { status } = await request("POST", "/auth/login", {
      origin: ALLOWED_ORIGIN,
      body: credentials,
      headers: { "sec-fetch-site": "cross-site" },
    });

    assert.equal(status, 200);
  });

  await t.test("safe methods are not checked", async (t) => {
    const request = await startAuthApp(t, createPrismaStub(await createUser()));

    const { status } = await request("GET", "/auth/me", { origin: "https://evil.example" });

    assert.equal(status, 401, "дошло до проверки токена, а не до 403");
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

function createProbeController() {
  class Probe {
    open() {
      return { ok: true };
    }

    closed() {
      return { ok: true };
    }

    write() {
      return { ok: true };
    }
  }

  const decorate = (method, ...decorators) => {
    const descriptor = Object.getOwnPropertyDescriptor(Probe.prototype, method);
    for (const decorator of decorators) decorator(Probe.prototype, method, descriptor);
  };

  Controller("probe")(Probe);
  decorate("open", Get("open"), Public());
  decorate("closed", Get("closed"));
  decorate("write", Post("write"));

  return Probe;
}

test("global access guard", async (t) => {
  await t.test("a route without @Public() needs an access token", async (t) => {
    const request = await startAuthApp(t, createPrismaStub(await createUser()), {
      controllers: [createProbeController()],
    });

    assert.equal(
      (await request("GET", "/probe/closed")).status,
      401,
      "забытый декоратор закрывает",
    );
    assert.equal((await request("POST", "/probe/write")).status, 401);
    assert.equal((await request("GET", "/probe/open")).status, 200, "@Public() открывает");
  });

  await t.test("a valid token opens a route without @Public()", async (t) => {
    const request = await startAuthApp(t, createPrismaStub(await createUser()), {
      controllers: [createProbeController()],
    });
    const { body } = await request("POST", "/auth/login", { body: credentials });

    const { status } = await request("GET", "/probe/closed", { token: body.accessToken });

    assert.equal(status, 200);
  });

  await t.test("a route without @Public() is also covered by the origin check", async (t) => {
    const request = await startAuthApp(t, createPrismaStub(await createUser()), {
      controllers: [createProbeController()],
    });
    const { body } = await request("POST", "/auth/login", { body: credentials });

    const { status } = await request("POST", "/probe/write", {
      token: body.accessToken,
      origin: "https://evil.example",
    });

    assert.equal(status, 403, "CSRF-проверка стоит раньше токена");
  });
});
