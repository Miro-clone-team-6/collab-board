import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { PrismaService } from "../../prisma/prisma.service.js";

export const CLEANUP_JOB_NAME = "refresh-sessions-cleanup";

@Injectable()
export class RefreshSessionCleanupService {
  private readonly logger = new Logger(RefreshSessionCleanupService.name);

  constructor(private readonly prisma: PrismaService) {}

  // Раз в сутки, а не при входе: строки пользователя, который больше не
  // возвращается, иначе не удалил бы никто.
  @Cron(CronExpression.EVERY_DAY_AT_3AM, { name: CLEANUP_JOB_NAME })
  async removeDeadSessions(): Promise<number> {
    // Условие только по expiresAt. Отозванная, но ещё не истёкшая строка —
    // это детектор кражи: по ней refresh узнаёт, что предъявлен уже
    // ротированный токен, и закрывает все сессии пользователя. Удалить её
    // раньше срока значит отдать такой токен в обычный 401.
    const { count } = await this.prisma.refreshSession.deleteMany({
      where: { expiresAt: { lte: new Date() } },
    });

    if (count > 0) this.logger.log(`Удалено истёкших refresh-сессий: ${count}`);

    return count;
  }
}
