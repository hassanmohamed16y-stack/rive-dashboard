import apiClient from "./apiClient";

export type AgentEventStatus = "pending" | "sending" | "delivered" | "failed";

export interface AgentLinkStats {
  sending_enabled: boolean;
  test_mode: boolean;
  counts: Record<AgentEventStatus, number>;
}

export interface AgentEventRow {
  id: string;
  type: string;
  status: AgentEventStatus | string;
  attempts: number;
  nextTryAt?: string;
  lastError?: string | null;
  deliveredAt?: string | null;
  createdAt: string;
}

export interface AgentEventPage {
  data: AgentEventRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** حالة ربط الوكيل الذكي وعدد الأحداث (GET /api/v1/admin/agent-events/stats) */
export const getAgentLinkStats = async (): Promise<AgentLinkStats> => {
  const response = await apiClient.get("/api/v1/admin/agent-events/stats");
  return response.data;
};

/** آخر الأحداث المرسلة للوكيل (GET /api/v1/admin/agent-events) */
export const getAgentEvents = async (
  params: { status?: AgentEventStatus; page?: number; limit?: number } = {},
): Promise<AgentEventPage> => {
  const response = await apiClient.get("/api/v1/admin/agent-events", {
    params: { page: 1, limit: 20, ...params },
  });
  const d = response.data ?? {};
  return {
    data: Array.isArray(d.data) ? d.data : [],
    total: d.total ?? 0,
    page: d.page ?? 1,
    limit: d.limit ?? 20,
    totalPages: d.totalPages ?? 0,
  };
};

/** إعادة إرسال حدث فشل (POST /api/v1/admin/agent-events/:id/resend) */
export const resendAgentEvent = async (id: string): Promise<void> => {
  await apiClient.post(`/api/v1/admin/agent-events/${encodeURIComponent(id)}/resend`);
};
