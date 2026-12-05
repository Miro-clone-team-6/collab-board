import { Module } from "@nestjs/common";
import type { ConfigType } from "@nestjs/config";
import { JwtModule } from "@nestjs/jwt";
import { authConfig } from "../../config/auth.config.js";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { AccessTokenGuard } from "./guards/access-token.guard.js";
import { RefreshSessionCleanupService } from "./refresh-session-cleanup.service.js";

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [authConfig.KEY],
      useFactory: (auth: ConfigType<typeof authConfig>) => ({
        secret: auth.accessSecret,
        // expiresIn в секундах: число @nestjs/jwt принимает без лишних типов.
        signOptions: { expiresIn: Math.floor(auth.accessTtlMs / 1000) },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, AccessTokenGuard, RefreshSessionCleanupService],
})
export class AuthModule {}
