import { createHash, randomBytes } from "node:crypto";

// 256 случайных бит не перебираются, поэтому для поиска достаточно SHA-256 без соли.
export function createInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
