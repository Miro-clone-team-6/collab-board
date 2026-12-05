import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import {
  createUser,
  credentials,
  findCookie,
  readCookie,
  startAuthApp,
  USER_ID,
} from "./auth-app.mjs";

const COOKIE = "refreshToken";

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

// Хранилище сессий в памяти: ротация держится на findUnique по хешу
// и условном updateMany.
function createPrismaStub({ user = null, sessions = [] } = {}) {
  const store = sessions.map((row) => ({ ...row }));

  const matches = (row, where) =>
    (where.tokenHash === undefined || row.tokenHash === where.tokenHash) &&
    (where.userId === undefined || row.userId === where.userId) &&
    (where.revokedAt === undefined || row.revokedAt === where.revokedAt);

  const prisma = {
    sessions: store,
    user: {
      findUnique: async ({ where }) => {
        if (user === null) return null;
        if (where.email !== undefined) return where.email === user.email ? user : null;
        return where.id === user.id ? user : null;
      },
    },
    refreshSession: {
      findUnique: async ({ where }) =>
        store.find((row) => row.tokenHash === where.tokenHash) ?? null,
      updateMany: async ({ where, data }) => {
        const found = store.filter((row) => matches(row, where));
        for (const row of found) Object.assign(row, data);
        return { count: found.length };
      },
      create: async ({ data }) => {
        // revokedAt и replacedByTokenHash в колонках по умолчанию NULL: без
        // этого заглушка отдавала undefined, и сервис считал свежую сессию
        // отозванной.
        const row = { revokedAt: null, replacedByTokenHash: null, ...data };
        store.push(row);
        return row;
      },
    },
    $transaction: async (callback) => callback(prisma),
  };

  return prisma;
}

async function signIn(request) {
  const { cookies } = await request("POST", "/auth/login", { body: credentials });
  return readCookie(cookies, COOKIE).value;
}

test("refresh", async (t) => {
  await t.test("rotates the session and issues a new cookie", async (t) => {
    const prisma = createPrismaStub({ user: await createUser() });
    const request = await startAuthApp(t, prisma);
    const first = await signIn(request);

    const { status, body, cookies } = await request("POST", "/auth/refresh", {
      cookie: `${COOKIE}=${first}`,
    });

    assert.equal(status, 200);
    assert.deepEqual(Object.keys(body).toSorted(), ["accessToken", "expiresIn"]);

    const second = readCookie(cookies, COOKIE).value;
    assert.notEqual(second, first, "кука заменяется новым токеном");

    assert.equal(prisma.sessions.length, 2, "старая строка остаётся, рядом появляется новая");
    const [old, fresh] = prisma.sessions;
    assert.ok(old.revokedAt instanceof Date, "старая сессия отозвана");
    assert.equal(old.tokenHash, sha256(first));
    assert.equal(fresh.revokedAt, null, "новая сессия активна");
    assert.equal(fresh.tokenHash, sha256(second));
  });

  await t.test("reusing a long-rotated token closes every session of the user", async (t) => {
    const prisma = createPrismaStub({ user: await createUser() });
    const request = await startAuthApp(t, prisma);
    const first = await signIn(request);

    const rotated = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${first}` });
    const second = readCookie(rotated.cookies, COOKIE).value;

    // Старим отзыв: в пределах grace-окна повтор считается гонкой клиента,
    // а утечкой — только позже.
    prisma.sessions[0].revokedAt = new Date(Date.now() - 60_000);

    const replay = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${first}` });
    assert.equal(replay.status, 401);
    assert.equal(replay.body.error, "INVALID_REFRESH_SESSION");

    assert.ok(
      prisma.sessions.every((row) => row.revokedAt !== null),
      "все сессии пользователя закрыты",
    );
    const afterLockout = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${second}` });
    assert.equal(afterLockout.status, 401, "свежий токен тоже перестаёт работать");
  });

  await t.test("a parallel retry inside the grace window keeps every session", async (t) => {
    const prisma = createPrismaStub({ user: await createUser() });
    const request = await startAuthApp(t, prisma);
    const first = await signIn(request);

    const rotated = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${first}` });
    const second = readCookie(rotated.cookies, COOKIE).value;

    // Тот же токен сразу вторым запросом: так ведёт себя клиент, у которого
    // разом получили 401 несколько параллельных запросов.
    const retry = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${first}` });

    assert.equal(retry.status, 200, "гонка клиента — не утечка");
    assert.deepEqual(Object.keys(retry.body).toSorted(), ["accessToken", "expiresIn"]);
    assert.equal(
      findCookie(retry.cookies, COOKIE),
      undefined,
      "куку не перезаписываем: у клиента уже лежит новая",
    );
    assert.equal(prisma.sessions.length, 2, "лишней сессии не появилось");

    const alive = prisma.sessions.find((row) => row.revokedAt === null);
    assert.ok(alive !== undefined, "сессия после ротации осталась живой");
    assert.equal(alive.tokenHash, sha256(second));

    const after = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${second}` });
    assert.equal(after.status, 200, "новый токен продолжает работать");
  });

  await t.test("a retry racing with logout answers 401 without closing anything", async (t) => {
    const prisma = createPrismaStub({ user: await createUser() });
    const request = await startAuthApp(t, prisma);
    const token = await signIn(request);

    await request("POST", "/auth/logout", { cookie: `${COOKIE}=${token}` });
    const retry = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${token}` });

    assert.equal(retry.status, 401);
    // Выход замены не оставляет, поэтому новой сессии быть не должно —
    // но и чужие сессии закрывать не за что.
    assert.equal(prisma.sessions.length, 1);
    assert.equal(prisma.sessions[0].replacedByTokenHash, null);
  });

  await t.test("a missing or unknown cookie answers 401", async (t) => {
    const prisma = createPrismaStub({ user: await createUser() });
    const request = await startAuthApp(t, prisma);

    assert.equal((await request("POST", "/auth/refresh")).status, 401);
    const unknown = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=nothing-like-it` });
    assert.equal(unknown.status, 401);
    assert.deepEqual(prisma.sessions, [], "сессия не создаётся");
  });

  await t.test("an expired session answers 401 and is not treated as stolen", async (t) => {
    const expired = "expired-refresh-token-value";
    const prisma = createPrismaStub({
      user: await createUser(),
      sessions: [
        {
          userId: USER_ID,
          tokenHash: sha256(expired),
          userAgent: null,
          ip: null,
          expiresAt: new Date(Date.now() - 1000),
          revokedAt: null,
          replacedByTokenHash: null,
        },
      ],
    });
    const request = await startAuthApp(t, prisma);

    const { status } = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${expired}` });

    assert.equal(status, 401);
    assert.equal(prisma.sessions.length, 1, "новая сессия не создаётся");
    assert.equal(prisma.sessions[0].revokedAt, null, "истечение срока — не признак кражи");
  });
});

test("logout", async (t) => {
  await t.test("closes the session, clears the cookie and blocks refresh", async (t) => {
    const prisma = createPrismaStub({ user: await createUser() });
    const request = await startAuthApp(t, prisma);
    const token = await signIn(request);

    const { status, body, cookies } = await request("POST", "/auth/logout", {
      cookie: `${COOKIE}=${token}`,
    });

    assert.equal(status, 204);
    assert.equal(body, undefined, "у 204 тела нет");

    const cleared = readCookie(cookies, COOKIE);
    assert.equal(cleared.value, "", "кука обнуляется");
    assert.match(cleared.attributes, /Path=\/api\/v1\/auth/, "path совпадает с установленным");

    assert.ok(prisma.sessions[0].revokedAt instanceof Date, "сессия отозвана в БД");

    const after = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${token}` });
    assert.equal(after.status, 401, "обменять токен после выхода нельзя");
  });

  await t.test("without a cookie it still answers 204", async (t) => {
    const prisma = createPrismaStub({ user: await createUser() });
    const request = await startAuthApp(t, prisma);

    const { status } = await request("POST", "/auth/logout");

    assert.equal(status, 204, "выход не отвечает 401, иначе из мёртвой сессии не выйти");
    assert.deepEqual(prisma.sessions, []);
  });
});
