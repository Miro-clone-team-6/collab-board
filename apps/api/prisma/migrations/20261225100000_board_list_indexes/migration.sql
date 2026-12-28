-- CreateIndex
CREATE INDEX "boards_deletedAt_updatedAt_id_idx" ON "boards"("deletedAt", "updatedAt", "id");

-- CreateIndex
CREATE INDEX "boards_deletedAt_createdAt_id_idx" ON "boards"("deletedAt", "createdAt", "id");

-- CreateIndex
CREATE INDEX "boards_deletedAt_title_id_idx" ON "boards"("deletedAt", "title", "id");

-- CreateIndex
CREATE INDEX "board_members_userId_role_idx" ON "board_members"("userId", "role");

-- Поиск по названию идёт через ILIKE '%q%', для него нужен триграммный индекс.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "boards_title_trgm_idx" ON "boards" USING gin ("title" gin_trgm_ops);
