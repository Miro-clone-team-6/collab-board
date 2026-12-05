import { Module } from "@nestjs/common";
import type { ConfigType } from "@nestjs/config";
import { JwtModule } from "@nestjs/jwt";
import { ThrottlerModule } from "@nestjs/throttler";
import { authConfig } from "../../config/auth.config.js";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { AccessTokenGuard } from "./guards/access-token.guard.js";
import { TrustedOriginGuard } from "./guards/trusted-origin.guard.js";
import { RefreshSessionCleanupService } from "./refresh-session-cleanup.service.js";

// Предел на остальные эндпоинты модуля; вход и регистрация режутся жёстче
// через @Throttle в контроллере. Хранилище в памяти, поэтому предел действует
// на экземпляр API, а не на кластер.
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
  providers: [AuthService, AccessTokenGuard, TrustedOriginGuard, RefreshSessionCleanupService],
})
export class AuthModule {}
