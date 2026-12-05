import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import type { ConfigType } from "@nestjs/config";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import type { CookieOptions, Request, Response } from "express";
import { ZodSerializerDto, ZodSerializerInterceptor } from "nestjs-zod";
import { authConfig } from "../../config/auth.config.js";
import { httpConfig } from "../../config/http.config.js";
import type { User } from "../../generated/prisma/client.js";
import { AuthService } from "./auth.service.js";
import { CurrentUser } from "./decorators/current-user.decorator.js";
import { LoginRequestDto } from "./dto/login-request.dto.js";
import { RegisterRequestDto } from "./dto/register-request.dto.js";
import { SessionResponseDto } from "./dto/session-response.dto.js";
import { UserResponseDto } from "./dto/user-response.dto.js";
import { toUserResponse } from "./dto/user-response.mapper.js";
import { AccessTokenGuard } from "./guards/access-token.guard.js";
import { TrustedOriginGuard } from "./guards/trusted-origin.guard.js";
import { REFRESH_COOKIE_NAME, refreshCookieOptions } from "./refresh-cookie.js";
import type { SessionResult } from "./types/session.js";

function readRefreshCookie(request: Request): string | undefined {
  const value: unknown = request.cookies?.[REFRESH_COOKIE_NAME];
  return typeof value === "string" ? value : undefined;
}

// Argon2id считается на каждой попытке входа, в том числе с неизвестным
// email, поэтому предел нужен не только против перебора пароля, но и чтобы
// неаутентифицированный поток запросов не съел память и CPU.
const SENSITIVE_THROTTLE = { default: { ttl: 60_000, limit: 10 } };

@ApiTags("Auth")
@Controller("auth")
@UseGuards(ThrottlerGuard)
@ApiTooManyRequestsResponse({ description: "Too many requests" })
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    @Inject(httpConfig.KEY) private readonly http: ConfigType<typeof httpConfig>,
    @Inject(authConfig.KEY) private readonly auth: ConfigType<typeof authConfig>,
  ) {}

  @Post("register")
  @Throttle(SENSITIVE_THROTTLE)
  @UseInterceptors(ZodSerializerInterceptor)
  @ZodSerializerDto(UserResponseDto)
  @ApiOperation({ summary: "Register a user" })
  @ApiCreatedResponse({ description: "Registered", type: UserResponseDto })
  @ApiBadRequestResponse({ description: "Invalid request body" })
  @ApiConflictResponse({ description: "Email is already taken" })
  async register(@Body() body: RegisterRequestDto): Promise<UserResponseDto> {
    return this.authService.register(body);
  }

  @Post("login")
  @Throttle(SENSITIVE_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(ZodSerializerInterceptor)
  @ZodSerializerDto(SessionResponseDto)
  @ApiOperation({ summary: "Sign in and open a refresh session" })
  @ApiOkResponse({ description: "Signed in", type: SessionResponseDto })
  @ApiBadRequestResponse({ description: "Invalid request body" })
  @ApiUnauthorizedResponse({ description: "Invalid email or password" })
  async login(
    @Body() body: LoginRequestDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SessionResponseDto> {
    const result = await this.authService.login(body, {
      userAgent: request.get("user-agent"),
      ip: request.ip,
    });

    this.setRefreshCookie(response, result);
    return result.body;
  }

  @Post("refresh")
  @UseGuards(TrustedOriginGuard)
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(ZodSerializerInterceptor)
  @ZodSerializerDto(SessionResponseDto)
  @ApiOperation({ summary: "Exchange the refresh cookie for a new access token" })
  @ApiOkResponse({ description: "Session rotated", type: SessionResponseDto })
  @ApiUnauthorizedResponse({ description: "Missing, revoked or expired refresh session" })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SessionResponseDto> {
    const result = await this.authService.refresh(readRefreshCookie(request), {
      userAgent: request.get("user-agent"),
      ip: request.ip,
    });

    this.setRefreshCookie(response, result);
    return result.body;
  }

  @Post("logout")
  @UseGuards(TrustedOriginGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Close the refresh session" })
  @ApiNoContentResponse({ description: "Session closed" })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.authService.logout(readRefreshCookie(request));

    // Кука убирается всегда, и ответ не бывает 401: иначе клиент с мёртвой
    // сессией не смог бы выйти, а браузер продолжил бы присылать токен.
    response.clearCookie(REFRESH_COOKIE_NAME, this.cookieOptions());
  }

  @Get("me")
  @UseGuards(AccessTokenGuard)
  @ApiBearerAuth()
  @UseInterceptors(ZodSerializerInterceptor)
  @ZodSerializerDto(UserResponseDto)
  @ApiOperation({ summary: "Current user" })
  @ApiOkResponse({ description: "Current user", type: UserResponseDto })
  @ApiUnauthorizedResponse({ description: "Missing, expired or invalid access token" })
  me(@CurrentUser() user: User): UserResponseDto {
    return toUserResponse(user);
  }

  private setRefreshCookie(response: Response, result: SessionResult): void {
    if (result.refresh === undefined) return;

    response.cookie(REFRESH_COOKIE_NAME, result.refresh.token, {
      ...this.cookieOptions(),
      maxAge: result.refresh.ttlMs,
    });
  }

  private cookieOptions(): CookieOptions {
    return refreshCookieOptions({
      isProduction: this.http.isProduction,
      crossSite: this.auth.cookieCrossSite,
    });
  }
}
