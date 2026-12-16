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

const { clearAccessToken, getAccessToken } = await import("../src/shared/api/access-token.ts");
const { ApiError } = await import("../src/shared/api/api-error.ts");
const { register } = await import("../src/entities/user/api/register.ts");
hooks.deregister();

test("failed login after register uses a separate message", async () => {
  clearAccessToken();
  const calls = [];
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (input) => {
    const path = String(input);
    calls.push(path);

    if (path === "/api/v1/auth/register") {
      return Response.json(
        {
          id: "0f1d2c3b-4a59-4687-9c0d-1e2f3a4b5c6d",
          email: "anya@example.com",
          name: "Аня",
          avatarUrl: null,
          createdAt: "2026-12-02T10:00:00.000Z",
        },
        { status: 201 },
      );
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
    await assert.rejects(
      register({ email: "anya@example.com", name: "Аня", password: "correct-horse-battery" }),
      (error) => {
        assert.ok(error instanceof Error);
        assert.equal(error instanceof ApiError, false);
        assert.equal(error.message, "Аккаунт создан, но войти не удалось. Попробуйте войти.");
        return true;
      },
    );
    assert.deepEqual(calls, ["/api/v1/auth/register", "/api/v1/auth/login"]);
    assert.equal(getAccessToken(), null);
  } finally {
    globalThis.fetch = originalFetch;
    clearAccessToken();
  }
});
