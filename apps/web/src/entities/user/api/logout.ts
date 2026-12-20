import { clearAccessToken } from "@/shared/api/access-token";
import { publicRequest } from "@/shared/api/request";

const noContent = {
  safeParse(data: unknown) {
    if (data === undefined) return { success: true as const, data: undefined };
    return { success: false as const };
  },
};

export async function logout(): Promise<void> {
  await publicRequest("/api/v1/auth/logout", { method: "POST", schema: noContent });
  clearAccessToken();
}
