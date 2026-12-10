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

function deferred() {
  let resolve;
  const promise = new Promise((settle) => {
    resolve = settle;
  });

  return { promise, resolve };
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function createPrismaStub({ user = null, sessions = [] } = {}) {
  const store = sessions.map((row) => ({ ...row }));
  const lockedUserIds = [];
  let transaction = Promise.resolve();

  const matches = (row, where) =>
    (where.tokenHash === undefined || row.tokenHash === where.tokenHash) &&
    (where.userId === undefined || row.userId === where.userId) &&
    (where.sessionId === undefined || row.sessionId === where.sessionId) &&
    (where.revokedAt === undefined || row.revokedAt === where.revokedAt);

  const prisma = {
    sessions: store,
    lockedUserIds,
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
        // В колонках по умолчанию NULL: иначе заглушка отдаёт undefined,
        // и сервис считает свежую сессию отозванной.
        const row = { revokedAt: null, replacedByTokenHash: null, ...data };
        store.push(row);
        return row;
      },
    },
    $transaction: (callback, { isolationLevel }) => {
      assert.equal(isolationLevel, "ReadCommitted");
      const result = transaction.then(() =>
        callback({
          ...prisma,
          $queryRaw: async (strings, userId) => {
            assert.match(strings.join("?"), /FROM "users" WHERE id = \? FOR NO KEY UPDATE/);
            lockedUserIds.push(userId);
            return user?.id === userId ? [{ id: userId }] : [];
          },
        }),
      );
      transaction = result.catch(() => {});
      return result;
    },
  };

  return prisma;
}

const HOUR_MS = 60 * 60 * 1000;

function sessionRow(overrides = {}) {
  return {
    userId: USER_ID,
    sessionId: "session-1",
    tokenHash: sha256("token"),
    userAgent: null,
    ip: null,
    expiresAt: new Date(Date.now() + HOUR_MS),
    absoluteExpiresAt: new Date(Date.now() + 2 * HOUR_MS),
    revokedAt: null,
    replacedByTokenHash: null,
    ...overrides,
  };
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

    // Старим отзыв: внутри grace-окна повтор — это гонка, а не утечка.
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

  await t.test("a repeated token inside the grace window keeps every session", async (t) => {
    const prisma = createPrismaStub({ user: await createUser() });
    const request = await startAuthApp(t, prisma);
    const first = await signIn(request);

    const rotated = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${first}` });
    const second = readCookie(rotated.cookies, COOKIE).value;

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

  await t.test("two parallel requests with one cookie both answer 200", async (t) => {
    const prisma = createPrismaStub({ user: await createUser() });
    const request = await startAuthApp(t, prisma);
    const first = await signIn(request);

    // Держим транзакции, пока оба запроса не прочитают живую сессию: без этого
    // второй успеет прийти уже к отозванной строке, и гонки не выйдет.
    const bothRead = deferred();
    let reads = 0;
    const { findUnique } = prisma.refreshSession;
    prisma.refreshSession.findUnique = async (args) => {
      const row = await findUnique(args);
      if (args.where.tokenHash === sha256(first) && ++reads === 2) bothRead.resolve();
      return row;
    };
    const { $transaction } = prisma;
    prisma.$transaction = async (callback, options) => {
      await bothRead.promise;
      return $transaction(callback, options);
    };

    const answers = await Promise.all([
      request("POST", "/auth/refresh", { cookie: `${COOKIE}=${first}` }),
      request("POST", "/auth/refresh", { cookie: `${COOKIE}=${first}` }),
    ]);

    for (const { status, body } of answers) {
      assert.equal(status, 200, "гонка параллельных запросов — не утечка");
      assert.deepEqual(Object.keys(body).toSorted(), ["accessToken", "expiresIn"]);
    }

    assert.equal(prisma.sessions.length, 2, "ротация проходит ровно один раз");
    const alive = prisma.sessions.filter((row) => row.revokedAt === null);
    assert.equal(alive.length, 1, "живой остаётся одна сессия");

    const issued = answers
      .map(({ cookies }) => findCookie(cookies, COOKIE))
      .filter((cookie) => cookie !== undefined);
    assert.equal(issued.length, 1, "куку ставит только победитель ротации");
    assert.equal(alive[0].tokenHash, sha256(readCookie(issued, COOKIE).value));

    const after = await request("POST", "/auth/refresh", {
      cookie: `${COOKIE}=${readCookie(issued, COOKIE).value}`,
    });
    assert.equal(after.status, 200, "новый токен продолжает работать");
  });

  await t.test("a retry racing with logout answers 401 without closing anything", async (t) => {
    const prisma = createPrismaStub({ user: await createUser() });
    const request = await startAuthApp(t, prisma);
    const token = await signIn(request);

    await request("POST", "/auth/logout", { cookie: `${COOKIE}=${token}` });
    const retry = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${token}` });

    assert.equal(retry.status, 401);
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
        sessionRow({ tokenHash: sha256(expired), expiresAt: new Date(Date.now() - 1000) }),
      ],
    });
    const request = await startAuthApp(t, prisma);

    const { status } = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${expired}` });

    assert.equal(status, 401);
    assert.equal(prisma.sessions.length, 1, "новая сессия не создаётся");
    assert.equal(prisma.sessions[0].revokedAt, null, "истечение срока — не признак кражи");
  });

  await t.test(
    "an expired and revoked token answers 401 and keeps the other sessions",
    async (t) => {
      const expired = "expired-and-rotated-token";
      const other = sessionRow({ sessionId: "session-2", tokenHash: sha256("other-device") });
      const prisma = createPrismaStub({
        user: await createUser(),
        sessions: [
          sessionRow({
            tokenHash: sha256(expired),
            expiresAt: new Date(Date.now() - 1000),
            revokedAt: new Date(Date.now() - 60_000),
            replacedByTokenHash: sha256("successor"),
          }),
          other,
        ],
      });
      const request = await startAuthApp(t, prisma);

      const { status } = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${expired}` });

      assert.equal(status, 401);
      assert.equal(prisma.sessions[1].revokedAt, null, "чужая сессия не закрыта");
    },
  );

  await t.test(
    "a token closed by logout does not close other devices after the grace",
    async (t) => {
      const prisma = createPrismaStub({ user: await createUser() });
      const request = await startAuthApp(t, prisma);
      const first = await signIn(request);
      const phone = await signIn(request);

      await request("POST", "/auth/logout", { cookie: `${COOKIE}=${first}` });
      prisma.sessions[0].revokedAt = new Date(Date.now() - 60_000);

      const replay = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${first}` });

      assert.equal(replay.status, 401);
      assert.equal(prisma.sessions[1].revokedAt, null, "телефон остался в сессии");
      const stillWorks = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${phone}` });
      assert.equal(stillWorks.status, 200);
    },
  );

  await t.test("logout with an already replaced token closes the new one too", async (t) => {
    const prisma = createPrismaStub({ user: await createUser() });
    const request = await startAuthApp(t, prisma);
    const first = await signIn(request);

    const rotated = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${first}` });
    const second = readCookie(rotated.cookies, COOKIE).value;

    // Выход пришёл со старым токеном: ротация успела раньше.
    const logout = await request("POST", "/auth/logout", { cookie: `${COOKIE}=${first}` });
    assert.equal(logout.status, 204);
    assert.deepEqual(prisma.lockedUserIds, [USER_ID, USER_ID], "ротация и выход берут один замок");

    assert.ok(
      prisma.sessions.every((row) => row.revokedAt !== null),
      "живой строки у сессии не осталось",
    );
    const after = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${second}` });
    assert.equal(after.status, 401, "новый токен после выхода не работает");
  });

  await t.test("logout closes only its own session", async (t) => {
    const prisma = createPrismaStub({ user: await createUser() });
    const request = await startAuthApp(t, prisma);
    const laptop = await signIn(request);
    await signIn(request);

    await request("POST", "/auth/logout", { cookie: `${COOKIE}=${laptop}` });

    assert.ok(prisma.sessions[0].revokedAt instanceof Date);
    assert.equal(prisma.sessions[1].revokedAt, null);
  });

  await t.test("every rotation keeps the session id and the absolute deadline", async (t) => {
    const prisma = createPrismaStub({ user: await createUser() });
    const request = await startAuthApp(t, prisma);
    const first = await signIn(request);

    await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${first}` });

    const [old, fresh] = prisma.sessions;
    assert.equal(fresh.sessionId, old.sessionId);
    assert.equal(fresh.absoluteExpiresAt.getTime(), old.absoluteExpiresAt.getTime());
  });

  await t.test("a session past its absolute deadline cannot be refreshed", async (t) => {
    const token = "old-session-token";
    const prisma = createPrismaStub({
      user: await createUser(),
      sessions: [
        sessionRow({
          tokenHash: sha256(token),
          absoluteExpiresAt: new Date(Date.now() - 1000),
        }),
      ],
    });
    const request = await startAuthApp(t, prisma);

    const { status } = await request("POST", "/auth/refresh", { cookie: `${COOKIE}=${token}` });

    assert.equal(status, 401, "токен ещё жив, но сессия исчерпана");
    assert.equal(prisma.sessions.length, 1);
  });

  await t.test("the last token of a session never outlives the deadline", async (t) => {
    const token = "near-the-end-token";
    const deadline = new Date(Date.now() + 5 * 60_000);
    const prisma = createPrismaStub({
      user: await createUser(),
      sessions: [sessionRow({ tokenHash: sha256(token), absoluteExpiresAt: deadline })],
    });
    const request = await startAuthApp(t, prisma);

    const { status, cookies } = await request("POST", "/auth/refresh", {
      cookie: `${COOKIE}=${token}`,
    });

    assert.equal(status, 200);
    assert.equal(prisma.sessions[1].expiresAt.getTime(), deadline.getTime());
    const maxAge = Number(/Max-Age=(\d+)/.exec(readCookie(cookies, COOKIE).attributes)?.[1]);
    assert.ok(maxAge <= 300 && maxAge > 290, `кука живёт до конца сессии, а не ${maxAge} с`);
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
