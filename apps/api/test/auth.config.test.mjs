import assert from "node:assert/strict";
import { test } from "node:test";
import { readAuthConfig } from "../dist/config/auth.config.js";

const SECRET = "test-access-secret-at-least-32-characters";

function read(overrides = {}) {
  return readAuthConfig({ JWT_ACCESS_SECRET: SECRET, ...overrides });
}

test("auth configuration", async (t) => {
  await t.test(
    "defaults to 15 minutes, 30 days, a 90-day session cap and a same-site cookie",
    () => {
      assert.deepEqual(read(), {
        accessSecret: SECRET,
        accessTtlMs: 15 * 60 * 1000,
        refreshTtlMs: 30 * 24 * 60 * 60 * 1000,
        refreshAbsoluteTtlMs: 90 * 24 * 60 * 60 * 1000,
        cookieCrossSite: false,
      });
    },
  );

  await t.test("a missing or short secret stops the start", () => {
    assert.throws(() => readAuthConfig({}), /JWT_ACCESS_SECRET/);
    assert.throws(() => read({ JWT_ACCESS_SECRET: "short" }), /JWT_ACCESS_SECRET/);
  });

  await t.test("a zero duration stops the start instead of answering 500", () => {
    assert.throws(() => read({ JWT_ACCESS_EXPIRATION: "0m" }), /JWT_ACCESS_EXPIRATION/);
    assert.throws(() => read({ JWT_REFRESH_EXPIRATION: "0d" }), /JWT_REFRESH_EXPIRATION/);
    assert.throws(
      () => read({ JWT_REFRESH_ABSOLUTE_EXPIRATION: "0d" }),
      /JWT_REFRESH_ABSOLUTE_EXPIRATION/,
    );
  });

  await t.test("a malformed duration stops the start", () => {
    assert.throws(() => read({ JWT_ACCESS_EXPIRATION: "15" }), /JWT_ACCESS_EXPIRATION/);
    assert.throws(() => read({ JWT_ACCESS_EXPIRATION: "15w" }), /JWT_ACCESS_EXPIRATION/);
  });

  await t.test("the cross-site flag takes only true or false", () => {
    assert.equal(read({ AUTH_COOKIE_CROSS_SITE: "true" }).cookieCrossSite, true);
    assert.equal(read({ AUTH_COOKIE_CROSS_SITE: "false" }).cookieCrossSite, false);
    assert.throws(() => read({ AUTH_COOKIE_CROSS_SITE: "1" }), /AUTH_COOKIE_CROSS_SITE/);
  });

  await t.test("durations are read in every supported unit", () => {
    assert.equal(read({ JWT_ACCESS_EXPIRATION: "30s" }).accessTtlMs, 30_000);
    assert.equal(read({ JWT_ACCESS_EXPIRATION: "2h" }).accessTtlMs, 7_200_000);
    assert.equal(read({ JWT_REFRESH_EXPIRATION: "7d" }).refreshTtlMs, 604_800_000);
    assert.equal(read({ JWT_REFRESH_ABSOLUTE_EXPIRATION: "7d" }).refreshAbsoluteTtlMs, 604_800_000);
  });
});
