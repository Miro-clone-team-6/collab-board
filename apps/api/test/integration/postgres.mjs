import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

export async function startPostgres(t) {
  const password = randomUUID();
  const container = execFileSync(
    "docker",
    [
      "run",
      "--rm",
      "-d",
      "-p",
      "127.0.0.1::5432",
      "-e",
      "POSTGRES_PASSWORD",
      "postgres:16.8-alpine3.21",
    ],
    {
      env: { ...process.env, POSTGRES_PASSWORD: password },
      encoding: "utf8",
    },
  ).trim();
  t.after(() => execFileSync("docker", ["stop", "-t", "2", container]));

  const address = execFileSync("docker", ["port", container, "5432/tcp"], {
    encoding: "utf8",
  }).trim();
  const url = `postgresql://postgres:${password}@${address}/postgres`;
  // Временный сервер инициализации слушает только Unix-сокет.
  for (let attempt = 0; ; attempt++) {
    try {
      execFileSync(
        "docker",
        ["exec", container, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"],
        {
          stdio: "ignore",
        },
      );
      break;
    } catch (error) {
      if (attempt >= 60) throw error;
      await delay(250);
    }
  }
  execFileSync("prisma", ["migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "inherit",
  });
  return url;
}
