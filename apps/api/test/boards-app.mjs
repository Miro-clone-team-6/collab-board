import "reflect-metadata";
import { JwtService } from "@nestjs/jwt";
import { Test } from "@nestjs/testing";
import { ThrottlerGuard } from "@nestjs/throttler";
import { AppModule } from "../dist/app.module.js";
import { authConfig, readAuthConfig } from "../dist/config/auth.config.js";
import { databaseConfig } from "../dist/config/database.config.js";
import { httpConfig, readHttpConfig } from "../dist/config/http.config.js";
import { configureApp } from "../dist/configure-app.js";
import { PrismaService } from "../dist/prisma/prisma.service.js";
import { TEST_SECRET } from "./auth-app.mjs";

export async function startBoardsApp(t, prisma, { rateLimit = false } = {}) {
  const builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(authConfig.KEY)
    .useValue(readAuthConfig({ JWT_ACCESS_SECRET: TEST_SECRET }))
    .overrideProvider(httpConfig.KEY)
    .useValue(readHttpConfig({ NODE_ENV: "test" }))
    .overrideProvider(databaseConfig.KEY)
    .useValue({ url: "postgresql://localhost/unused" })
    .overrideProvider(PrismaService)
    .useValue(prisma);
  // Интеграционные тесты делают десятки принятий подряд, поэтому лимит включается отдельно.
  if (!rateLimit) builder.overrideGuard(ThrottlerGuard).useValue({ canActivate: () => true });
  const module = await builder.compile();
  const app = module.createNestApplication();
  t.after(() => app.close());
  configureApp(app);
  await app.listen(0, "127.0.0.1");
  const url = await app.getUrl();
  const jwt = app.get(JwtService);

  async function request(method, path, { userId, token, body, origin } = {}) {
    const headers = {};
    if (userId) headers.authorization = `Bearer ${jwt.sign({ sub: userId })}`;
    if (token) headers.authorization = `Bearer ${token}`;
    if (origin) headers.origin = origin;
    if (body !== undefined) headers["content-type"] = "application/json";
    const response = await fetch(url + path, { method, headers, body: JSON.stringify(body) });
    const text = await response.text();
    return { status: response.status, body: text === "" ? undefined : JSON.parse(text) };
  }

  return { app, jwt, request };
}
