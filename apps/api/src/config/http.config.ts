import { registerAs } from "@nestjs/config";
import { z } from "zod";
import { envFilePath, readEnvFile } from "./env-file.js";

const origin = z.url().refine((value) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return ["http:", "https:"].includes(url.protocol) && url.origin === value;
});

const httpEnvironment = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  ALLOWED_ORIGINS: z
    .string()
    .transform((value) =>
      value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    )
    .pipe(z.array(origin))
    .optional(),
  TRUST_PROXY: z.string().optional(),
});

// Значение уходит в Express как есть: число прокси перед API, список адресов
// или готовое имя вроде loopback.
function toTrustProxy(value: string | undefined): boolean | number | string {
  if (value === undefined || value === "false") return false;
  if (value === "true") return true;
  if (/^\d+$/.test(value)) return Number(value);

  return value;
}

export function readHttpConfig(environment: NodeJS.ProcessEnv) {
  const result = httpEnvironment.safeParse(environment);
  if (!result.success) {
    const fields = [...new Set(result.error.issues.map((issue) => issue.path[0]))];
    throw new Error(`Invalid HTTP configuration: ${fields.join(", ")}`);
  }

  const { NODE_ENV, PORT, ALLOWED_ORIGINS, TRUST_PROXY } = result.data;
  return {
    port: PORT,
    isProduction: NODE_ENV === "production",
    allowedOrigins:
      ALLOWED_ORIGINS ??
      (NODE_ENV === "production" ? [] : ["http://localhost:3000", "http://127.0.0.1:3000"]),
    trustProxy: toTrustProxy(TRUST_PROXY),
  };
}

export const httpConfig = registerAs("http", () =>
  readHttpConfig({ ...readEnvFile(envFilePath), ...process.env }),
);
