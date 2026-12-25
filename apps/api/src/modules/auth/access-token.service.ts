import { Injectable } from "@nestjs/common";
import { JwtService, TokenExpiredError } from "@nestjs/jwt";
import type { User } from "../../generated/prisma/client.js";
import { PrismaService } from "../../prisma/prisma.service.js";

type AccessTokenResult =
  | { user: User; expiresAt: number | undefined }
  | { user: null; reason: "unauthorized" | "expired" };

@Injectable()
export class AccessTokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async authenticate(token: string): Promise<AccessTokenResult> {
    let payload: { sub?: unknown; exp?: number };
    try {
      payload = await this.jwt.verifyAsync<typeof payload>(token);
    } catch (error) {
      return {
        user: null,
        reason: error instanceof TokenExpiredError ? "expired" : "unauthorized",
      };
    }

    if (typeof payload?.sub !== "string" || payload.sub.length === 0) {
      return { user: null, reason: "unauthorized" };
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (user === null) return { user: null, reason: "unauthorized" };

    return { user, expiresAt: payload.exp === undefined ? undefined : payload.exp * 1_000 };
  }
}
