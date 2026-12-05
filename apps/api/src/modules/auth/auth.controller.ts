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
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { Request, Response } from "express";
import { ZodSerializerDto, ZodSerializerInterceptor } from "nestjs-zod";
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
import { REFRESH_COOKIE_NAME, refreshCookieOptions } from "./refresh-cookie.js";
import type { SessionResult } from "./types/session.js";

function readRefreshCookie(request: Request): string | undefined {
  const value: unknown = request.cookies?.[REFRESH_COOKIE_NAME];
  return typeof value === "string" ? value : undefined;
}

@ApiTags("Auth")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    @Inject(httpConfig.KEY) private readonly http: ConfigType<typeof httpConfig>,
  ) {}

  @Post("register")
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
  // Вход не создаёт HTTP-ресурс, поэтому 200, а не 201.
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
    response.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions(this.http.isProduction));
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

  // Транспорт refresh-токена — забота контроллера, сервис про куки не знает.
  private setRefreshCookie(response: Response, result: SessionResult): void {
    response.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
      ...refreshCookieOptions(this.http.isProduction),
      maxAge: result.refreshTtlMs,
    });
  }
}
