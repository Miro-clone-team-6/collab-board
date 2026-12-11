import { registerAs } from "@nestjs/config";
import { z } from "zod";
import { readEnvFile, rootEnvFilePath } from "./env-file.js";

// Ноль запрещён: он дал бы expiresIn: 0, который не проходит схему ответа.
const DURATION = /^([1-9]\d*)([smhd])$/;
const UNIT_MS = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 } as const;

const duration = z.string().regex(DURATION);

const flag = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

function toMilliseconds(value: string): number {
  const match = DURATION.exec(value);
  if (match === null) throw new Error(`Invalid duration: ${value}`);

  const [, amount, unit] = match;
  return Number(amount) * UNIT_MS[unit as keyof typeof UNIT_MS];
}

const authEnvironment = z.object({
  // Без значения по умолчанию: секрет, зашитый в код, опаснее упавшего старта.
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRATION: duration.default("15m"),
  JWT_REFRESH_EXPIRATION: duration.default("30d"),
  // Предел жизни сессии: сколько бы раз клиент ни обновлял токен,
  // после этого срока от входа он входит заново.
  JWT_REFRESH_ABSOLUTE_EXPIRATION: duration.default("90d"),
  AUTH_COOKIE_CROSS_SITE: flag,
});

export function readAuthConfig(environment: NodeJS.ProcessEnv) {
  const result = authEnvironment.safeParse(environment);
  if (!result.success) {
    const fields = [...new Set(result.error.issues.map((issue) => issue.path[0]))];
    throw new Error(`Invalid auth configuration: ${fields.join(", ")}`);
  }

  const {
    JWT_ACCESS_SECRET,
    JWT_ACCESS_EXPIRATION,
    JWT_REFRESH_EXPIRATION,
    JWT_REFRESH_ABSOLUTE_EXPIRATION,
  } = result.data;
  return {
    accessSecret: JWT_ACCESS_SECRET,
    accessTtlMs: toMilliseconds(JWT_ACCESS_EXPIRATION),
    refreshTtlMs: toMilliseconds(JWT_REFRESH_EXPIRATION),
    refreshAbsoluteTtlMs: toMilliseconds(JWT_REFRESH_ABSOLUTE_EXPIRATION),
    cookieCrossSite: result.data.AUTH_COOKIE_CROSS_SITE,
  };
}

// apps/api/.env уже в process.env — его читает ConfigModule. Корневой .env
// Nest не читает, поэтому он подмешивается здесь, под значениями процесса.
export const authConfig = registerAs("auth", () =>
  readAuthConfig({ ...readEnvFile(rootEnvFilePath), ...process.env }),
);
