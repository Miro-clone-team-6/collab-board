import { clearAccessToken } from "@/shared/api/access-token";
import { ApiError } from "@/shared/api/api-error";
import { request } from "@/shared/api/request";

const noContent = {
  safeParse(data: unknown) {
    if (data === undefined) return { success: true as const, data: undefined };
    return { success: false as const };
  },
};

export async function logout(): Promise<void> {
  try {
    await request("/api/v1/auth/logout", { method: "POST", schema: noContent });
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
  }

  clearAccessToken();
}
