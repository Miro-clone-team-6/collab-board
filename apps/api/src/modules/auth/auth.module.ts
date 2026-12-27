import { Module } from "@nestjs/common";
import type { ConfigType } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { JwtModule } from "@nestjs/jwt";
import { ThrottlerModule } from "@nestjs/throttler";
import { authConfig } from "../../config/auth.config.js";
import { AccessTokenService } from "./access-token.service.js";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { AccessTokenGuard } from "./guards/access-token.guard.js";
import { TrustedOriginGuard } from "./guards/trusted-origin.guard.js";
import { RefreshSessionCleanupService } from "./refresh-session-cleanup.service.js";

export const AUTH_THROTTLE = { ttl: 60_000, limit: 60 };

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [authConfig.KEY],
      useFactory: (auth: ConfigType<typeof authConfig>) => ({
        secret: auth.accessSecret,
        signOptions: { expiresIn: Math.floor(auth.accessTtlMs / 1000) },
      }),
    }),
    ThrottlerModule.forRoot({ throttlers: [AUTH_THROTTLE] }),
  ],
  controllers: [AuthController],
  providers: [
    AccessTokenService,
    AuthService,
    RefreshSessionCleanupService,
    // Глобальные guard'ы идут в порядке регистрации: сначала CSRF, потом
    // токен, чтобы чужая страница не доходила даже до проверки токена.
    { provide: APP_GUARD, useClass: TrustedOriginGuard },
    { provide: APP_GUARD, useClass: AccessTokenGuard },
  ],
  exports: [AccessTokenService],
})
export class AuthModule {}
