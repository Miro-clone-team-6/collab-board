export const boardsQueryKey = ["boards"] as const;

export function boardListQueryKey(filters: Record<string, string | undefined>) {
  return [...boardsQueryKey, "list", filters] as const;
}
