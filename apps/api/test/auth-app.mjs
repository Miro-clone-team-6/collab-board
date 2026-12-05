// Общее поднятие auth-модуля и фикстуры для тестов. Файл не матчится
// на *.test.mjs, поэтому в прогон как отдельный тест не попадает.
import "reflect-metadata";
import assert from "node:assert/strict";
import { APP_FILTER, APP_PIPE } from "@nestjs/core";
import { JwtModule } from "@nestjs/jwt";
import { Test } from "@nestjs/testing";
import { ThrottlerModule } from "@nestjs/throttler";
import { hash } from "@node-rs/argon2";
import cookieParser from "cookie-parser";
import { ZodValidationPipe } from "nestjs-zod";
import { authConfig } from "../dist/config/auth.config.js";
import { httpConfig } from "../dist/config/http.config.js";
import { HttpExceptionFilter } from "../dist/errors/http-exception.filter.js";
import { AuthController } from "../dist/modules/auth/auth.controller.js";
import { AuthService } from "../dist/modules/auth/auth.service.js";
import { AccessTokenGuard } from "../dist/modules/auth/guards/access-token.guard.js";
import { TrustedOriginGuard } from "../dist/modules/auth/guards/trusted-origin.guard.js";
import { PrismaService } from "../dist/prisma/prisma.service.js";

export const TEST_SECRET = "test-access-secret-at-least-32-characters";
export const OTHER_SECRET = "another-secret-at-least-32-characters-long";
export const ACCESS_TTL_MS = 15 * 60 * 1000;
export const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const USER_ID = "0f1d2c3b-4a59-4687-9c0d-1e2f3a4b5c6d";
export const EMAIL = "anya@example.com";
export const PASSWORD = "correct-horse-battery";
export const credentials = { email: EMAIL, password: PASSWORD };

export const ALLOWED_ORIGIN = "http://localhost:3000";

export async function createUser(overrides = {}) {
  return {
    id: USER_ID,
    email: EMAIL,
    name: "Аня",
    passwordHash: await hash(PASSWORD),
    avatarUrl: null,
    createdAt: new Date("2026-12-02T10:00:00.000Z"),
    updatedAt: new Date("2026-12-02T10:00:00.000Z"),
    ...overrides,
  };
}

export function findCookie(cookies, name) {
  return cookies.find((item) => item.startsWith(`${name}=`));
}

export function readCookie(cookies, name) {
  const cookie = findCookie(cookies, name);
  assert.ok(cookie !== undefined, `кука ${name} не установлена`);
  return { value: cookie.slice(`${name}=`.length).split(";")[0], attributes: cookie };
}

// Подменяется только граница БД. JWT, Argon2id, guard, валидация входа,
// разбор кук и фильтр ошибок в тестах настоящие.
export async function startAuthApp(
  t,
  prisma,
  { secret = TEST_SECRET, crossSite = false, throttle } = {},
) {
  const module = await Test.createTestingModule({
    imports: [
      JwtModule.register({ secret, signOptions: { expiresIn: ACCESS_TTL_MS / 1000 } }),
      // Предел по умолчанию поднят: он не предмет этих тестов. @Throttle
      // на входе и регистрации при этом действует как в приложении.
      ThrottlerModule.forRoot({ throttlers: [throttle ?? { ttl: 60_000, limit: 1000 }] }),
    ],
    controllers: [AuthController],
    providers: [
      AuthService,
      AccessTokenGuard,
      TrustedOriginGuard,
      { provide: PrismaService, useValue: prisma },
      {
        provide: authConfig.KEY,
        useValue: {
          accessSecret: secret,
          accessTtlMs: ACCESS_TTL_MS,
          refreshTtlMs: REFRESH_TTL_MS,
          cookieCrossSite: crossSite,
        },
      },
      {
        provide: httpConfig.KEY,
        useValue: {
          isProduction: false,
          port: 3001,
          allowedOrigins: [ALLOWED_ORIGIN],
          trustProxy: false,
        },
      },
      { provide: APP_FILTER, useClass: HttpExceptionFilter },
      { provide: APP_PIPE, useClass: ZodValidationPipe },
    ],
  }).compile();

  const app = module.createNestApplication();
  // В приложении его подключает configureApp; без него request.cookies пуст.
  app.use(cookieParser());
  await app.listen(0, "127.0.0.1");
  t.after(() => app.close());

  const url = await app.getUrl();

  async function request(method, path, { body, token, userAgent, cookie, origin } = {}) {
    const headers = {};
    if (body !== undefined) headers["content-type"] = "application/json";
    if (token !== undefined) headers.authorization = `Bearer ${token}`;
    if (userAgent !== undefined) headers["user-agent"] = userAgent;
    if (cookie !== undefined) headers.cookie = cookie;
    if (origin !== undefined) headers.origin = origin;

    const response = await fetch(url + path, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

    // У 204 тела нет, поэтому response.json() бросил бы ошибку.
    const text = await response.text();

    return {
      status: response.status,
      body: text === "" ? undefined : JSON.parse(text),
      cookies: response.headers.getSetCookie(),
    };
  }

  // Нужен тестам на Origin: совпадение с собственным адресом приложения
  // guard пропускает (так работает Swagger UI).
  request.origin = url;

  return request;
}
