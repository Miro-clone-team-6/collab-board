import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

const webSrc = new URL("../src/", import.meta.url).href;
const contractsSrc = new URL("../../../packages/contracts/src/", import.meta.url).href;

const hooks = registerHooks({
  resolve(specifier, context, next) {
    const parent = context.parentURL ?? "";
    if (specifier === "@packages/contracts" && parent.startsWith(webSrc)) {
      return { url: new URL("index.ts", contractsSrc).href, shortCircuit: true };
    }
    if (specifier.startsWith("@/") && parent.startsWith(webSrc)) {
      return { url: new URL(`${specifier.slice(2)}.ts`, webSrc).href, shortCircuit: true };
    }

    const fromProject = parent.startsWith(webSrc) || parent.startsWith(contractsSrc);
    if (
      fromProject &&
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      !specifier.endsWith(".ts")
    ) {
      return next(`${specifier}.ts`, context);
    }

    return next(specifier, context);
  },
});

const { clearAccessToken, getAccessToken, setAccessToken } = await import(
  "../src/shared/api/access-token.ts"
);
const { refreshSession } = await import("../src/shared/api/refresh-session.ts");
const { authRequest, publicRequest } = await import("../src/shared/api/request.ts");
const { logout } = await import("../src/entities/user/api/logout.ts");
const { loginFieldErrors, registerFieldErrors, authFormError } = await import(
  "../src/features/auth/model/field-errors.ts"
);
const { ApiError } = await import("../src/shared/api/api-error.ts");
hooks.deregister();

const passthroughSchema = {
  safeParse(data) {
    return { success: true, data };
  },
};

function authorizationOf(init) {
  return new Headers(init?.headers).get("Authorization");
}

test("concurrent refresh calls share one request", async (t) => {
  clearAccessToken();
  const reply = Promise.withResolvers();
  const fetch = t.mock.method(globalThis, "fetch", () => reply.promise);
  const refreshing = Promise.all([refreshSession(), refreshSession()]);
  reply.resolve(Response.json({ accessToken: "fresh", expiresIn: 900 }));
  assert.deepEqual(await refreshing, [true, true]);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(getAccessToken(), "fresh");
});

test("failed refresh drops the access token", async (t) => {
  setAccessToken("stale");
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 401 }));
  assert.equal(await refreshSession(), false);
  assert.equal(getAccessToken(), null);
});

for (const status of [429, 503]) {
  test(`refresh ${status} preserves the session and reports the HTTP error`, async (t) => {
    setAccessToken("stale");
    t.mock.method(globalThis, "fetch", async () => new Response(null, { status }));
    await assert.rejects(refreshSession(), { name: "ApiError", status });
    assert.equal(getAccessToken(), "stale");
  });
}

test("invalid HTTP 200 refresh replies preserve the session and report a response error", async (t) => {
  setAccessToken("stale");
  const responses = [Response.json({ accessToken: "fresh" }), new Response("{")];
  t.mock.method(globalThis, "fetch", async () => responses.shift());

  for (let attempt = 0; attempt < 2; attempt++) {
    await assert.rejects(refreshSession(), {
      name: "ApiError",
      status: 200,
      code: null,
      issues: [],
    });
    assert.equal(getAccessToken(), "stale");
  }
});

test("a delayed HTTP 401 uses the token already refreshed by another caller", async (t) => {
  setAccessToken("stale");
  const initial = Promise.withResolvers();
  const authorization = [];
  const fetch = t.mock.method(globalThis, "fetch", (path, init) => {
    if (path === "/api/v1/auth/refresh") {
      return Response.json({ accessToken: "fresh", expiresIn: 900 });
    }
    authorization.push(authorizationOf(init));
    return authorization.length === 1 ? initial.promise : Response.json({ ok: true });
  });

  const request = authRequest("/probe", { schema: passthroughSchema });
  assert.equal(await refreshSession(), true);
  initial.resolve(new Response(null, { status: 401 }));
  assert.deepEqual(await request, { ok: true });
  assert.deepEqual(authorization, ["Bearer stale", "Bearer fresh"]);
  assert.equal(
    fetch.mock.calls.filter(({ arguments: [path] }) => path.endsWith("/refresh")).length,
    1,
  );
});

test("logout waits for cookie rotation and discards the late token", async (t) => {
  setAccessToken("stale");
  const reply = Promise.withResolvers();
  const seen = [];
  t.mock.method(globalThis, "fetch", (path) => {
    seen.push(path);
    return path.endsWith("/refresh") ? reply.promise : new Response(null, { status: 204 });
  });

  const refreshing = refreshSession();
  const loggingOut = logout();
  assert.equal(await refreshSession(), false);
  assert.deepEqual(seen, ["/api/v1/auth/refresh"]);
  reply.resolve(Response.json({ accessToken: "late-token", expiresIn: 900 }));
  assert.equal(await refreshing, false);
  await loggingOut;
  assert.deepEqual(seen, ["/api/v1/auth/refresh", "/api/v1/auth/logout"]);
  assert.equal(getAccessToken(), null);
});

test("a failed logout keeps the current session", async (t) => {
  setAccessToken("current");
  t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("Failed to fetch");
  });
  await assert.rejects(logout(), { name: "ApiError", status: 0 });
  assert.equal(getAccessToken(), "current");
});

test("a refresh result from an old session cannot change a newly signed in session", async (t) => {
  setAccessToken("old");
  const reply = Promise.withResolvers();
  t.mock.method(globalThis, "fetch", () => reply.promise);
  const refreshing = refreshSession();
  clearAccessToken();
  setAccessToken("new");
  reply.resolve(Response.json({ accessToken: "old-refreshed", expiresIn: 900 }));
  assert.equal(await refreshing, false);
  assert.equal(getAccessToken(), "new");
});

test("network failure of refreshSession throws and keeps the access token", async () => {
  setAccessToken("stale");
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async () => {
    throw new TypeError("Failed to fetch");
  };

  try {
    await assert.rejects(refreshSession(), (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 0);
      assert.equal(error.message, "Не удалось связаться с сервером. Попробуйте снова.");
      return true;
    });
    assert.equal(getAccessToken(), "stale");
  } finally {
    globalThis.fetch = originalFetch;
    clearAccessToken();
  }
});

test("publicRequest omits Authorization and authRequest sends the access token", async () => {
  setAccessToken("session-token");
  const seen = [];
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (input, init) => {
    seen.push({
      path: String(input),
      authorization: authorizationOf(init),
    });
    return Response.json({ ok: true });
  };

  try {
    await publicRequest("/api/v1/auth/login", {
      method: "POST",
      body: { email: "ada@example.com", password: "secret" },
      schema: passthroughSchema,
    });
    await authRequest("/api/v1/auth/me", { schema: passthroughSchema });

    assert.deepEqual(seen, [
      { path: "/api/v1/auth/login", authorization: null },
      { path: "/api/v1/auth/me", authorization: "Bearer session-token" },
    ]);
  } finally {
    globalThis.fetch = originalFetch;
    clearAccessToken();
  }
});

test("login and register reject fields before a request", () => {
  assert.equal(
    loginFieldErrors({ email: "not-an-email", password: "" }).email,
    "Укажите почту, не длиннее 254 символов.",
  );
  assert.equal(
    loginFieldErrors({ email: "ada@example.com", password: "" }).password,
    "Введите пароль.",
  );
  assert.equal(
    registerFieldErrors({ name: "", email: "ada@example.com", password: "short" }).password,
    "От 8 до 128 символов.",
  );
  assert.deepEqual(loginFieldErrors({ email: "ada@example.com", password: "secret" }), {});
});

test("form error keeps a fallback text when the api message is empty", () => {
  const empty = authFormError(new ApiError(500, null, [], ""), "login");
  assert.equal(empty.form, "Не удалось выполнить запрос. Попробуйте снова.");
  assert.deepEqual(empty.fields, {});

  const unknown = authFormError("failed", "register");
  assert.equal(unknown.form, "Не удалось выполнить запрос. Попробуйте снова.");
  assert.deepEqual(unknown.fields, {});
});
