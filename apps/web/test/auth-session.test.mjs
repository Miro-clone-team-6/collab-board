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
const { refreshAccessToken, refreshSession } = await import("../src/shared/api/refresh-session.ts");
const { authRequest, publicRequest } = await import("../src/shared/api/request.ts");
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

test("concurrent refresh calls share one request", async () => {
  clearAccessToken();
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 20));
    return Response.json({ accessToken: "fresh", expiresIn: 900 });
  };
  const slot = { pending: null };
  const [first, second] = await Promise.all([
    refreshAccessToken(slot, fetchImpl),
    refreshAccessToken(slot, fetchImpl),
  ]);

  assert.equal(calls, 1);
  assert.equal(first, true);
  assert.equal(second, true);
  assert.equal(getAccessToken(), "fresh");
});

test("failed refresh drops the access token", async () => {
  setAccessToken("stale");
  const ok = await refreshAccessToken(
    { pending: null },
    async () => new Response(null, { status: 401 }),
  );

  assert.equal(ok, false);
  assert.equal(getAccessToken(), null);
});

test("network failure of refresh keeps the access token", async () => {
  setAccessToken("stale");
  const ok = await refreshAccessToken({ pending: null }, async () => {
    throw new TypeError("Failed to fetch");
  });

  assert.equal(ok, false);
  assert.equal(getAccessToken(), "stale");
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
