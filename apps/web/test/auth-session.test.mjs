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
const { refreshAccessToken } = await import("../src/shared/api/refresh-session.ts");
const { loginFieldErrors, registerFieldErrors } = await import(
  "../src/features/auth/model/field-errors.ts"
);
hooks.deregister();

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
