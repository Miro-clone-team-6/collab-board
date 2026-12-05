import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { ConfigType } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { hash, verify } from "@node-rs/argon2";
import type { LoginRequest, RegisterRequest, UserResponse } from "@packages/contracts";
import { authConfig } from "../../config/auth.config.js";
import { Prisma } from "../../generated/prisma/client.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { toUserResponse } from "./dto/user-response.mapper.js";
import { EmailAlreadyTakenError } from "./errors/email-already-taken.error.js";
import { InvalidCredentialsError } from "./errors/invalid-credentials.error.js";
import { InvalidRefreshSessionError } from "./errors/invalid-refresh-session.error.js";
import type { ClientInfo, SessionResult } from "./types/session.js";

const UNIQUE_VIOLATION = "P2002";
const REFRESH_TOKEN_BYTES = 32;

// Argon2id-хеш случайной строки. Нужен, чтобы вход с незарегистрированным
// email занимал столько же времени, сколько вход с неверным паролем: иначе
// по времени ответа можно перебрать, какие адреса существуют.
const ABSENT_USER_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$w6ivy+zTbSTCIczlDvIc4A$lkUt+llbKujuN/p6aPVWyFnOc7aO+TQGwI3gnDwxWZA";

interface NewRefreshToken {
  token: string;
  tokenHash: string;
  expiresAt: Date;
}

// SHA-256, а не Argon2id: refresh-токен случайный и длинный, перебирать его
// нечем, поэтому медленный хеш не нужен.
function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function passwordMatches(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    // Строки, перенесённые миграцией, содержат 'migrated:no-password'.
    // Argon2id такой хеш не разбирает и бросает ошибку: это не сбой сервера,
    // а именно невозможность входа.
    return false;
  }
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    @Inject(authConfig.KEY) private readonly auth: ConfigType<typeof authConfig>,
  ) {}

  async register({ email, name, password }: RegisterRequest): Promise<UserResponse> {
    // Хеширование до запроса в БД: Argon2id специально медленный, держать
    // на нём соединение не нужно.
    const passwordHash = await hash(password);

    try {
      const user = await this.prisma.user.create({ data: { email, name, passwordHash } });
      return toUserResponse(user);
    } catch (error) {
      // Занятость email проверяет сам индекс, а не отдельный SELECT: между
      // проверкой и вставкой могла бы вклиниться чужая регистрация.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === UNIQUE_VIOLATION
      ) {
        throw new EmailAlreadyTakenError({ cause: error });
      }

      throw error;
    }
  }

  async login({ email, password }: LoginRequest, client: ClientInfo): Promise<SessionResult> {
    const user = await this.prisma.user.findUnique({ where: { email } });

    // Пароль проверяется и когда пользователя нет — см. ABSENT_USER_HASH.
    const matches = await passwordMatches(user?.passwordHash ?? ABSENT_USER_HASH, password);
    if (user === null || !matches) throw new InvalidCredentialsError();

    const refresh = this.createRefreshToken();
    await this.prisma.refreshSession.create({ data: this.sessionData(user.id, refresh, client) });

    return this.issueSession(user.id, refresh);
  }

  async refresh(token: string | undefined, client: ClientInfo): Promise<SessionResult> {
    if (token === undefined) throw new InvalidRefreshSessionError();

    const tokenHash = hashRefreshToken(token);
    const session = await this.prisma.refreshSession.findUnique({ where: { tokenHash } });
    if (session === null) throw new InvalidRefreshSessionError();

    if (session.revokedAt !== null) {
      // Отозванный токен предъявлен снова. Настоящий клиент после ротации им
      // больше не пользуется, значит копия утекла: закрываем все сессии
      // пользователя, пусть войдёт заново.
      await this.revokeUserSessions(session.userId);
      throw new InvalidRefreshSessionError();
    }

    if (session.expiresAt.getTime() <= Date.now()) throw new InvalidRefreshSessionError();

    const user = await this.prisma.user.findUnique({ where: { id: session.userId } });
    if (user === null) throw new InvalidRefreshSessionError();

    const refresh = this.createRefreshToken();

    const rotated = await this.prisma.$transaction(async (tx) => {
      // Условие revokedAt: null делает отзыв атомарным. Если один и тот же
      // токен пришёл двумя запросами сразу, второй обновит ноль строк и новую
      // сессию не создаст — иначе из одного токена вышли бы две живые сессии.
      const revoked = await tx.refreshSession.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (revoked.count === 0) return false;

      await tx.refreshSession.create({ data: this.sessionData(user.id, refresh, client) });
      return true;
    });

    if (!rotated) throw new InvalidRefreshSessionError();

    return this.issueSession(user.id, refresh);
  }

  async logout(token: string | undefined): Promise<void> {
    if (token === undefined) return;

    // updateMany, а не update: отсутствующая или уже закрытая сессия — не
    // ошибка, повторный выход должен проходить так же, как первый.
    await this.prisma.refreshSession.updateMany({
      where: { tokenHash: hashRefreshToken(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async revokeUserSessions(userId: string): Promise<void> {
    await this.prisma.refreshSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private createRefreshToken(): NewRefreshToken {
    const token = randomBytes(REFRESH_TOKEN_BYTES).toString("base64url");

    return {
      token,
      tokenHash: hashRefreshToken(token),
      expiresAt: new Date(Date.now() + this.auth.refreshTtlMs),
    };
  }

  private sessionData(userId: string, refresh: NewRefreshToken, client: ClientInfo) {
    return {
      userId,
      tokenHash: refresh.tokenHash,
      userAgent: client.userAgent ?? null,
      ip: client.ip ?? null,
      expiresAt: refresh.expiresAt,
    };
  }

  private async issueSession(userId: string, refresh: NewRefreshToken): Promise<SessionResult> {
    const accessToken = await this.jwt.signAsync({ sub: userId });

    return {
      body: { accessToken, expiresIn: Math.floor(this.auth.accessTtlMs / 1000) },
      refreshToken: refresh.token,
      refreshTtlMs: this.auth.refreshTtlMs,
    };
  }
}
