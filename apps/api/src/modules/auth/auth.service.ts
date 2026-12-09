import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { ConfigType } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { hash, verify } from "@node-rs/argon2";
import type { LoginRequest, RegisterRequest, UserResponse } from "@packages/contracts";
import { authConfig } from "../../config/auth.config.js";
import { Prisma, type RefreshSession } from "../../generated/prisma/client.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { toUserResponse } from "./dto/user-response.mapper.js";
import { EmailAlreadyTakenError } from "./errors/email-already-taken.error.js";
import { InvalidCredentialsError } from "./errors/invalid-credentials.error.js";
import { InvalidRefreshSessionError } from "./errors/invalid-refresh-session.error.js";
import type { ClientInfo, SessionResult } from "./types/session.js";

const UNIQUE_VIOLATION = "P2002";
const REFRESH_TOKEN_BYTES = 32;

// Повтор ротированного токена — утечка, но не сразу: браузер штатно шлёт
// несколько refresh разом, когда параллельные запросы получили 401.
const REPLAY_GRACE_MS = 10_000;

// Argon2id-хеш случайной строки: вход с неизвестным email обязан занимать
// столько же времени, сколько вход с неверным паролем.
const ABSENT_USER_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$w6ivy+zTbSTCIczlDvIc4A$lkUt+llbKujuN/p6aPVWyFnOc7aO+TQGwI3gnDwxWZA";

interface NewRefreshToken {
  token: string;
  tokenHash: string;
  sessionId: string;
  ttlMs: number;
  expiresAt: Date;
  absoluteExpiresAt: Date;
}

// Что новая строка наследует от предыдущей поколения той же сессии.
interface SessionLifetime {
  sessionId: string;
  absoluteExpiresAt: Date;
}

function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// Строка мертва, когда вышел срок токена или всей сессии.
function isExpired(session: RefreshSession): boolean {
  const now = Date.now();
  return session.expiresAt.getTime() <= now || session.absoluteExpiresAt.getTime() <= now;
}

async function passwordMatches(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    // Хеш 'migrated:no-password' из миграции Argon2id не разбирает.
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
    const passwordHash = await hash(password);

    try {
      const user = await this.prisma.user.create({ data: { email, name, passwordHash } });
      return toUserResponse(user);
    } catch (error) {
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

    const matches = await passwordMatches(user?.passwordHash ?? ABSENT_USER_HASH, password);
    if (user === null || !matches) throw new InvalidCredentialsError();

    const refresh = this.createRefreshToken({
      sessionId: randomUUID(),
      absoluteExpiresAt: new Date(Date.now() + this.auth.refreshAbsoluteTtlMs),
    });
    await this.prisma.refreshSession.create({ data: this.sessionData(user.id, refresh, client) });

    return this.issueSession(user.id, refresh);
  }

  async refresh(token: string | undefined, client: ClientInfo): Promise<SessionResult> {
    if (token === undefined) throw new InvalidRefreshSessionError();

    const tokenHash = hashRefreshToken(token);
    const session = await this.prisma.refreshSession.findUnique({ where: { tokenHash } });
    if (session === null || isExpired(session)) throw new InvalidRefreshSessionError();

    const result = await this.prisma.$transaction(
      async (tx) => {
        if (!(await this.lockUser(tx, session.userId))) throw new InvalidRefreshSessionError();

        const current = await tx.refreshSession.findUnique({ where: { tokenHash } });
        // Пока ждали блокировку, токен мог истечь, смениться или быть отозван.
        if (current === null || isExpired(current)) throw new InvalidRefreshSessionError();
        if (current.revokedAt !== null) return this.replaySession(tx, current, current.revokedAt);

        const refresh = this.createRefreshToken(current);
        const revoked = await tx.refreshSession.updateMany({
          where: { tokenHash, revokedAt: null },
          data: { revokedAt: new Date(), replacedByTokenHash: refresh.tokenHash },
        });
        if (revoked.count === 0) throw new InvalidRefreshSessionError();

        await tx.refreshSession.create({ data: this.sessionData(current.userId, refresh, client) });
        return this.issueSession(current.userId, refresh);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );

    // Возвращаем ошибку после коммита, чтобы сохранить общий отзыв сессий.
    if (result === null) throw new InvalidRefreshSessionError();
    return result;
  }

  async logout(token: string | undefined): Promise<void> {
    if (token === undefined) return;

    const session = await this.prisma.refreshSession.findUnique({
      where: { tokenHash: hashRefreshToken(token) },
    });
    if (session === null) return;

    await this.prisma.$transaction(
      async (tx) => {
        if (!(await this.lockUser(tx, session.userId))) return;

        await tx.refreshSession.updateMany({
          where: { userId: session.userId, sessionId: session.sessionId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  private async lockUser(tx: Prisma.TransactionClient, userId: string): Promise<boolean> {
    // Строка пользователя общая для ротации и всех операций отзыва.
    const users = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "users" WHERE id = ${userId} FOR NO KEY UPDATE
    `;
    return users.length > 0;
  }

  // Внутри grace-окна можно выдать access-токен только для живого преемника.
  // Поздний повтор ротированного токена отзывает все сессии пользователя.
  private async replaySession(
    tx: Prisma.TransactionClient,
    session: RefreshSession,
    revokedAt: Date,
  ): Promise<SessionResult | null> {
    if (session.replacedByTokenHash === null) throw new InvalidRefreshSessionError();

    if (Date.now() - revokedAt.getTime() > REPLAY_GRACE_MS) {
      await tx.refreshSession.updateMany({
        where: { userId: session.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return null;
    }

    const replacement = await tx.refreshSession.findUnique({
      where: { tokenHash: session.replacedByTokenHash },
    });
    if (replacement === null || replacement.revokedAt !== null || isExpired(replacement)) {
      throw new InvalidRefreshSessionError();
    }

    return this.issueSession(replacement.userId);
  }

  // Токен не живёт дольше сессии: у последнего поколения срок обрезается
  // по absoluteExpiresAt.
  private createRefreshToken({ sessionId, absoluteExpiresAt }: SessionLifetime): NewRefreshToken {
    const token = randomBytes(REFRESH_TOKEN_BYTES).toString("base64url");
    const now = Date.now();
    const ttlMs = Math.min(this.auth.refreshTtlMs, absoluteExpiresAt.getTime() - now);

    return {
      token,
      tokenHash: hashRefreshToken(token),
      sessionId,
      ttlMs,
      expiresAt: new Date(now + ttlMs),
      absoluteExpiresAt,
    };
  }

  private sessionData(userId: string, refresh: NewRefreshToken, client: ClientInfo) {
    return {
      userId,
      sessionId: refresh.sessionId,
      tokenHash: refresh.tokenHash,
      userAgent: client.userAgent ?? null,
      ip: client.ip ?? null,
      expiresAt: refresh.expiresAt,
      absoluteExpiresAt: refresh.absoluteExpiresAt,
    };
  }

  private async issueSession(userId: string, refresh?: NewRefreshToken): Promise<SessionResult> {
    const accessToken = await this.jwt.signAsync({ sub: userId });
    const body = { accessToken, expiresIn: Math.floor(this.auth.accessTtlMs / 1000) };

    if (refresh === undefined) return { body };

    return { body, refresh: { token: refresh.token, ttlMs: refresh.ttlMs } };
  }
}
