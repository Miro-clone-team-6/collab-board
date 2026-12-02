import type { Prisma } from "../../src/generated/prisma/client.js";
import { SEED_USER_ID } from "./user.seed.js";

const PERSONAL_WORKSPACE_ID = "7f1e2c48-5b6a-4d3f-9c80-2a4b6d8e1f30";

export async function seedWorkspaces(tx: Prisma.TransactionClient): Promise<void> {
  await tx.workspace.upsert({
    where: { id: PERSONAL_WORKSPACE_ID },
    update: {},
    create: {
      id: PERSONAL_WORKSPACE_ID,
      name: "Личное пространство",
      ownerId: SEED_USER_ID,
      isPersonal: true,
    },
  });

  await tx.workspaceMember.upsert({
    where: { workspaceId_userId: { workspaceId: PERSONAL_WORKSPACE_ID, userId: SEED_USER_ID } },
    update: {},
    create: {
      workspaceId: PERSONAL_WORKSPACE_ID,
      userId: SEED_USER_ID,
      role: "owner",
    },
  });
}
