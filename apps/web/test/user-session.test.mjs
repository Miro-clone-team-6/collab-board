import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

const webSrc = new URL("../src/", import.meta.url).href;
const contractsSrc = new URL("../../../packages/contracts/src/", import.meta.url).href;
const userApiUrl = `data:text/javascript,${encodeURIComponent(
  [
    `export { login } from ${JSON.stringify(new URL("entities/user/api/login.ts", webSrc).href)};`,
    `export { register } from ${JSON.stringify(new URL("entities/user/api/register.ts", webSrc).href)};`,
    `export { me, meQueryOptions } from ${JSON.stringify(new URL("entities/user/api/me.ts", webSrc).href)};`,
  ].join("\n"),
)}`;

const hooks = registerHooks({
  resolve(specifier, context, next) {
    const parent = context.parentURL ?? "";
    const fromWeb = parent.startsWith(webSrc) || parent === userApiUrl;
    if (specifier === "@packages/contracts" && fromWeb) {
      return { url: new URL("index.ts", contractsSrc).href, shortCircuit: true };
    }
    if (specifier === "@/entities/user" && fromWeb) {
      return { url: userApiUrl, shortCircuit: true };
    }
    if (specifier.startsWith("@/") && fromWeb) {
      return { url: new URL(`${specifier.slice(2)}.ts`, webSrc).href, shortCircuit: true };
    }

    const fromProject = fromWeb || parent.startsWith(contractsSrc);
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

const { QueryClient } = await import("@tanstack/react-query");
const { clearAccessToken, getAccessToken, setAccessToken } = await import(
  "../src/shared/api/access-token.ts"
);
const { ApiError } = await import("../src/shared/api/api-error.ts");
const { meQueryOptions } = await import("../src/entities/user/api/me.ts");
const { register } = await import("../src/entities/user/api/register.ts");
const { registerAndSignIn } = await import("../src/features/auth/model/session.ts");
hooks.deregister();

const account = {
  email: "anya@example.com",
  name: "Аня",
  password: "correct-horse-battery",
};

const createdUser = {
  id: "0f1d2c3b-4a59-4687-9c0d-1e2f3a4b5c6d",
  email: "anya@example.com",
  name: "Аня",
  avatarUrl: null,
  createdAt: "2026-12-02T10:00:00.000Z",
};

test("register creates an account without signing in", async () => {
  clearAccessToken();
  const calls = [];
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (input) => {
    const path = String(input);
    calls.push(path);

    if (path === "/api/v1/auth/register") {
      return Response.json(createdUser, { status: 201 });
    }

    return new Response(null, { status: 500 });
  };

  try {
    await register(account);
    assert.deepEqual(calls, ["/api/v1/auth/register"]);
    assert.equal(getAccessToken(), null);
  } finally {
    globalThis.fetch = originalFetch;
    clearAccessToken();
  }
});

test("denied refresh leaves the me query as a guest", async () => {
  clearAccessToken();
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (input) => {
    if (String(input) === "/api/v1/auth/refresh") {
      return new Response(null, { status: 401 });
    }

    return new Response(null, { status: 500 });
  };

  try {
    const profile = await meQueryOptions.queryFn({ signal: undefined });
    assert.equal(profile, null);
    assert.equal(getAccessToken(), null);
  } finally {
    globalThis.fetch = originalFetch;
    clearAccessToken();
  }
});

test("denied refresh after unauthorized me leaves the query as a guest", async () => {
  setAccessToken("stale");
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (input) => {
    const path = String(input);
    if (path === "/api/v1/auth/me") {
      return Response.json(
        { statusCode: 401, error: "Unauthorized", message: "Unauthorized" },
        { status: 401 },
      );
    }
    if (path === "/api/v1/auth/refresh") {
      return new Response(null, { status: 401 });
    }

    return new Response(null, { status: 500 });
  };

  try {
    const profile = await meQueryOptions.queryFn({ signal: undefined });
    assert.equal(profile, null);
    assert.equal(getAccessToken(), null);
  } finally {
    globalThis.fetch = originalFetch;
    clearAccessToken();
  }
});

test("network failure of refresh keeps me from becoming a guest", async () => {
  setAccessToken("stale");
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (input) => {
    const path = String(input);
    if (path === "/api/v1/auth/me") {
      return Response.json(
        { statusCode: 401, error: "Unauthorized", message: "Unauthorized" },
        { status: 401 },
      );
    }
    if (path === "/api/v1/auth/refresh") {
      throw new TypeError("Failed to fetch");
    }

    return new Response(null, { status: 500 });
  };

  try {
    await assert.rejects(meQueryOptions.queryFn({ signal: undefined }), (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 0);
      return true;
    });
    assert.equal(getAccessToken(), "stale");
  } finally {
    globalThis.fetch = originalFetch;
    clearAccessToken();
  }
});

test("successful registerAndSignIn signs in and returns the profile", async () => {
  clearAccessToken();
  const calls = [];
  const originalFetch = globalThis.fetch;
  const queryClient = new QueryClient();

  globalThis.fetch = async (input, init) => {
    const path = String(input);
    calls.push({
      path,
      authorization: new Headers(init?.headers).get("Authorization"),
    });

    if (path === "/api/v1/auth/register") {
      return Response.json(createdUser, { status: 201 });
    }

    if (path === "/api/v1/auth/login") {
      return Response.json({ accessToken: "fresh", expiresIn: 900 });
    }

    if (path === "/api/v1/auth/me") {
      return Response.json(createdUser);
    }

    return new Response(null, { status: 500 });
  };

  try {
    const profile = await registerAndSignIn(queryClient, account);
    assert.deepEqual(profile, createdUser);
    assert.equal(getAccessToken(), "fresh");
    assert.deepEqual(calls, [
      { path: "/api/v1/auth/register", authorization: null },
      { path: "/api/v1/auth/login", authorization: null },
      { path: "/api/v1/auth/me", authorization: "Bearer fresh" },
    ]);
  } finally {
    globalThis.fetch = originalFetch;
    queryClient.clear();
    clearAccessToken();
  }
});

test("failed login after register uses a separate message", async () => {
  clearAccessToken();
  const calls = [];
  const originalFetch = globalThis.fetch;
  const queryClient = new QueryClient();

  globalThis.fetch = async (input) => {
    const path = String(input);
    calls.push(path);

    if (path === "/api/v1/auth/register") {
      return Response.json(createdUser, { status: 201 });
    }

    if (path === "/api/v1/auth/login") {
      return Response.json(
        { statusCode: 401, error: "INVALID_CREDENTIALS", message: "Invalid credentials" },
        { status: 401 },
      );
    }

    return new Response(null, { status: 500 });
  };

  try {
    await assert.rejects(registerAndSignIn(queryClient, account), (error) => {
      assert.ok(error instanceof Error);
      assert.equal(error instanceof ApiError, false);
      assert.equal(error.message, "Аккаунт создан, но войти не удалось. Попробуйте войти.");
      return true;
    });
    assert.deepEqual(calls, ["/api/v1/auth/register", "/api/v1/auth/login"]);
    assert.equal(getAccessToken(), null);
  } finally {
    globalThis.fetch = originalFetch;
    queryClient.clear();
    clearAccessToken();
  }
});
