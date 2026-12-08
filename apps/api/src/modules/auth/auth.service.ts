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
    if (session === null) throw new InvalidRefreshSessionError();

    // Срок проверяется раньше отзыва: просроченный токен — обычное дело и не
    // повод закрывать чужие сессии, даже если он к тому же отозван.
    if (isExpired(session)) throw new InvalidRefreshSessionError();

    if (session.revokedAt !== null) return this.replaySession(tokenHash);

    const user = await this.prisma.user.findUnique({ where: { id: session.userId } });
    if (user === null) throw new InvalidRefreshSessionError();

    const refresh = this.createRefreshToken(session);

    const rotated = await this.prisma.$transaction(async (tx) => {
      // Условие revokedAt: null делает отзыв атомарным: второй запрос с тем же
      // токеном обновит ноль строк, иначе из него вышли бы две живые сессии.
      const revoked = await tx.refreshSession.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date(), replacedByTokenHash: refresh.tokenHash },
      });
      if (revoked.count === 0) return false;

      await tx.refreshSession.create({ data: this.sessionData(user.id, refresh, client) });
      return true;
    });

    // Ротацию выиграл параллельный запрос: при чтении сессия была живой, но её
    // отозвали до транзакции. Для клиента это та же гонка, что и повтор токена.
    if (!rotated) return this.replaySession(tokenHash);

    return this.issueSession(user.id, refresh);
  }

  // Закрывает всю сессию, а не одну строку: токен, с которым пришли, мог уже
  // смениться параллельным refresh, и тогда живой осталась бы новая строка.
  async logout(token: string | undefined): Promise<void> {
    if (token === undefined) return;

    const session = await this.prisma.refreshSession.findUnique({
      where: { tokenHash: hashRefreshToken(token) },
    });
    if (session === null) return;

    // Пока проход находит живую строку, проходов нужно ещё один: ротация,
    // успевшая зафиксироваться после первого UPDATE, добавила строку, которой
    // его снимок не видел. Ротация, проигравшая UPDATE, строки уже не создаст.
    let revoked: number;
    do {
      ({ count: revoked } = await this.prisma.refreshSession.updateMany({
        where: { sessionId: session.sessionId, revokedAt: null },
        data: { revokedAt: new Date() },
      }));
    } while (revoked > 0);
  }

  // Токен отозван. Выход оставляет replacedByTokenHash пустым: это закрытая
  // сессия, а не утечка, и другие устройства не трогаются. Токен, который
  // заменили, внутри grace-окна отдаёт access-токен сессии-преемницы и не
  // трогает куку: у клиента она уже новая. За окном повтор означает утечку,
  // поэтому закрываются все сессии пользователя.
  private async replaySession(tokenHash: string): Promise<SessionResult> {
    const session = await this.prisma.refreshSession.findUnique({ where: { tokenHash } });
    if (session === null || session.revokedAt === null || session.replacedByTokenHash === null) {
      throw new InvalidRefreshSessionError();
    }

    // Строку перечитали, а срок мог выйти между чтениями: просрочка не повод
    // закрывать чужие сессии.
    if (isExpired(session)) throw new InvalidRefreshSessionError();

    if (Date.now() - session.revokedAt.getTime() > REPLAY_GRACE_MS) {
      await this.revokeUserSessions(session.userId);
      throw new InvalidRefreshSessionError();
    }

    const replacement = await this.activeSession(session.replacedByTokenHash);
    if (replacement === null) throw new InvalidRefreshSessionError();

    return this.issueSession(replacement.userId);
  }

  private async activeSession(tokenHash: string | null) {
    if (tokenHash === null) return null;

    const session = await this.prisma.refreshSession.findUnique({ where: { tokenHash } });
    if (session === null || session.revokedAt !== null) return null;

    return isExpired(session) ? null : session;
  }

  private async revokeUserSessions(userId: string): Promise<void> {
    await this.prisma.refreshSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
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
