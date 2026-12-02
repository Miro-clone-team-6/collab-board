import { hash } from "@node-rs/argon2";
import type { Prisma } from "../../src/generated/prisma/client.js";

export const SEED_USER_ID = "5dd3acb6-6179-44af-a593-85a2bb105670";
export const SEED_USER_EMAIL = "test@collab-board.local";

// Пароль для локальной разработки. Реальный пароль задаётся через окружение.
const DEFAULT_SEED_USER_PASSWORD = "collab-board-dev";

export async function seedUsers(tx: Prisma.TransactionClient): Promise<void> {
  const password = process.env.SEED_USER_PASSWORD || DEFAULT_SEED_USER_PASSWORD;

  await tx.user.upsert({
    where: { email: SEED_USER_EMAIL },
    update: {},
    create: {
      id: SEED_USER_ID,
      email: SEED_USER_EMAIL,
      name: "Тестовый Пользователь",
      passwordHash: await hash(password),
    },
  });
}
