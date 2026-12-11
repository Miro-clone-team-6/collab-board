import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_FILTER, APP_PIPE } from "@nestjs/core";
import { ScheduleModule } from "@nestjs/schedule";
import { ZodValidationPipe } from "nestjs-zod";
import { authConfig } from "./config/auth.config.js";
import { databaseConfig } from "./config/database.config.js";
import { envFilePath } from "./config/env-file.js";
import { httpConfig } from "./config/http.config.js";
import { HttpExceptionFilter } from "./errors/http-exception.filter.js";
import { AuthModule } from "./modules/auth/auth.module.js";
import { BoardsModule } from "./modules/boards/boards.module.js";
import { HealthModule } from "./modules/health/health.module.js";
import { UsersModule } from "./modules/users/users.module.js";
import { PrismaModule } from "./prisma/prisma.module.js";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath,
      load: [authConfig, databaseConfig, httpConfig],
    }),
    // Поднимает планировщик для @Cron во всём приложении: без forRoot
    // декораторы не находятся и задачи молча не запускаются.
    ScheduleModule.forRoot(),
    PrismaModule,
    HealthModule,
    UsersModule,
    BoardsModule,
    AuthModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    // Проверяет тело запроса по Zod-схеме DTO и отвечает 400. Один раз
    // на приложение, поэтому новым эндпоинтам отдельная настройка не нужна.
    { provide: APP_PIPE, useClass: ZodValidationPipe },
  ],
})
export class AppModule {}
