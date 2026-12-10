-- AlterTable
-- В "refresh_sessions" уже могут быть строки, поэтому NOT NULL ставится
-- в три шага: nullable-колонка, заполнение значений, включение NOT NULL.
ALTER TABLE "refresh_sessions" ADD COLUMN     "absoluteExpiresAt" TIMESTAMP(3),
ADD COLUMN     "sessionId" TEXT;

-- Прежняя строка становится сессией из одной строки: связи между поколениями
-- токена до этой миграции не хранились, а предел жизни совпадает с expiresAt.
UPDATE "refresh_sessions" SET "sessionId" = "id", "absoluteExpiresAt" = "expiresAt";

ALTER TABLE "refresh_sessions" ALTER COLUMN "absoluteExpiresAt" SET NOT NULL;
ALTER TABLE "refresh_sessions" ALTER COLUMN "sessionId" SET NOT NULL;

-- CreateIndex
CREATE INDEX "refresh_sessions_sessionId_revokedAt_idx" ON "refresh_sessions"("sessionId", "revokedAt");
