import { apiClient } from "./apiClient";

export type LoginSession = {
  id: string;
  userAgent: string | null;
  ip: string | null;
  lastActiveAt: string;
  current: boolean;
};

const unwrap = <T>(data: unknown): T => {
  const d = data as { data?: T } | T;
  return (
    d && typeof d === "object" && !Array.isArray(d) && "data" in (d as object) ? (d as { data: T }).data : d
  ) as T;
};

export const getSessions = async (): Promise<LoginSession[]> =>
  unwrap<LoginSession[]>((await apiClient.get("/api/v1/auth/sessions")).data);

export const revokeSession = async (id: string): Promise<void> => {
  await apiClient.delete(`/api/v1/auth/sessions/${encodeURIComponent(id)}`);
};

export const revokeOtherSessions = async (): Promise<number> =>
  Number(unwrap<{ revoked: number }>((await apiClient.post("/api/v1/auth/sessions/revoke-others")).data)?.revoked ?? 0);
