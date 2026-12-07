import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { verifyBoardSync } from "../apps/web/scripts/smoke-board-sync.mjs";

const { SMOKE_WEB_PORT = "13000", POSTGRES_USER, POSTGRES_DB } = process.env;
const webUrl = `http://127.0.0.1:${SMOKE_WEB_PORT}`;

async function get(path, retries = 0) {
  for (let attempt = 0; ; attempt += 1) {
    let response;
    try {
      response = await fetch(`${webUrl}${path}`, {
        redirect: "manual",
        signal: AbortSignal.timeout(5000),
      });
    } catch (error) {
      if (attempt >= retries || error.cause?.code !== "ECONNREFUSED") throw error;
      await delay(1000);
      continue;
    }

    assert.equal(response.status, 200, `${path}: expected HTTP 200, got ${response.status}`);
    return response;
  }
}

// Главная страница и ресурс из её HTML
const page = await get("/", 10);
const html = await page.text();
const asset = html.match(/(?:src|href)=["'](\/_next\/static\/[^"']+\.(?:css|js))["']/)?.[1];
assert.ok(asset, "The home page does not reference a JS or CSS asset under /_next/static/");
const staticResponse = await get(asset);
await staticResponse.body?.cancel();

// API и БД через прокси Next.js
const healthResponse = await get("/api/v1/health");
const health = await healthResponse.json();
assert.equal(health.status, "ok", "API is not ready");
assert.equal(health.database, "connected", "API is not connected to the database");

// Запись и чтение после миграции без сохранения строки
assert.ok(POSTGRES_USER && POSTGRES_DB, "Set POSTGRES_USER and POSTGRES_DB for the test database");
const note = execFileSync(
  "docker",
  [
    "compose",
    "exec",
    "-T",
    "postgres",
    "psql",
    "-X",
    "-qAt",
    "-v",
    "ON_ERROR_STOP=1",
    "-U",
    POSTGRES_USER,
    "-d",
    POSTGRES_DB,
  ],
  {
    encoding: "utf8",
    stdio: ["pipe", "pipe", "inherit"],
    input: `
      BEGIN;
      INSERT INTO public.health_checks (id, note) VALUES ('ci-smoke', 'migration-ok');
      SELECT note FROM public.health_checks WHERE id = 'ci-smoke';
      ROLLBACK;
    `,
  },
);
assert.equal(note.trim(), "migration-ok", "Could not read the test row from health_checks");

await verifyBoardSync(webUrl);

console.log("Smoke test passed: home page, static asset, API, database, and Socket.IO");
