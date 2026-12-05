import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { PrismaService } from "../../prisma/prisma.service.js";

export const CLEANUP_JOB_NAME = "refresh-sessions-cleanup";

@Injectable()
export class RefreshSessionCleanupService {
  private readonly logger = new Logger(RefreshSessionCleanupService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM, { name: CLEANUP_JOB_NAME })
  async removeDeadSessions(): Promise<number> {
    // Только по expiresAt: отозванная, но не истёкшая строка — детектор
    // утечки, по ней refresh узнаёт повтор ротированного токена.
    const { count } = await this.prisma.refreshSession.deleteMany({
      where: { expiresAt: { lte: new Date() } },
    });

    if (count > 0) this.logger.log(`Удалено истёкших refresh-сессий: ${count}`);

    return count;
  }
}
