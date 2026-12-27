import { endSession } from "@/shared/api/refresh-session";
import { publicRequest } from "@/shared/api/request";

const noContent = {
  safeParse(data: unknown) {
    if (data === undefined) return { success: true as const, data: undefined };
    return { success: false as const };
  },
};

export function logout(): Promise<void> {
  return endSession(() =>
    publicRequest("/api/v1/auth/logout", { method: "POST", schema: noContent }),
  );
}
