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

const { ApiError, apiErrorFromNetwork, apiErrorFromStatus } = await import(
  "../src/shared/api/api-error.ts"
);
hooks.deregister();

const DEFAULT_ERROR_TEXT = "Не удалось выполнить запрос. Попробуйте снова.";

test("contract error codes map to their texts", () => {
  const cases = [
    [401, "INVALID_CREDENTIALS", "Неверная почта или пароль."],
    [409, "EMAIL_ALREADY_TAKEN", "Эта почта уже зарегистрирована."],
    [401, "INVALID_REFRESH_SESSION", "Сессия истекла. Войдите снова."],
  ];

  for (const [status, code, text] of cases) {
    const error = apiErrorFromStatus(status, {
      statusCode: status,
      error: code,
      message: "Hidden server text",
    });

    assert.ok(error instanceof ApiError);
    assert.equal(error.status, status);
    assert.equal(error.code, code);
    assert.equal(error.message, text);
    assert.deepEqual(error.issues, []);
  }
});

test("rate limit and forbidden responses do not receive a code", () => {
  const limited = apiErrorFromStatus(429, {
    statusCode: 429,
    error: "INVALID_CREDENTIALS",
    message: "Too Many Requests",
  });
  const blocked = apiErrorFromStatus(403, {
    statusCode: 403,
    error: "Forbidden",
    message: "Forbidden",
  });

  assert.equal(limited.code, null);
  assert.equal(limited.status, 429);
  assert.equal(limited.message, "Слишком много попыток. Повторите через минуту.");
  assert.deepEqual(limited.issues, []);
  assert.equal(blocked.code, null);
  assert.equal(blocked.status, 403);
  assert.equal(blocked.message, "Запрос заблокирован. Этому сайту нельзя обращаться к API.");
  assert.deepEqual(blocked.issues, []);
});

test("field validation keeps issues and no code", () => {
  const error = apiErrorFromStatus(400, {
    statusCode: 400,
    message: "Validation failed",
    error: "Bad Request",
    errors: [{ path: ["password"], message: "Too small" }],
  });

  assert.equal(error.status, 400);
  assert.equal(error.code, null);
  assert.equal(error.message, "");
  assert.deepEqual(error.issues, [{ path: ["password"] }]);
});

test("unknown error value is not stored as a code", () => {
  const error = apiErrorFromStatus(401, {
    statusCode: 401,
    error: "Unauthorized",
    message: "Unauthorized",
  });

  assert.equal(error.code, null);
  assert.equal(error.message, DEFAULT_ERROR_TEXT);
  assert.notEqual(error.message, "");
  assert.deepEqual(error.issues, []);
});

test("server error without an application code uses the default text", () => {
  const error = apiErrorFromStatus(500, {
    statusCode: 500,
    error: "Internal Server Error",
    message: "Internal Server Error",
  });

  assert.equal(error.status, 500);
  assert.equal(error.code, null);
  assert.equal(error.message, DEFAULT_ERROR_TEXT);
  assert.notEqual(error.message, "");
  assert.deepEqual(error.issues, []);
});

test("network failure has no code", () => {
  const error = apiErrorFromNetwork();

  assert.equal(error.status, 0);
  assert.equal(error.code, null);
  assert.equal(error.message, "Не удалось связаться с сервером. Попробуйте снова.");
  assert.deepEqual(error.issues, []);
});
