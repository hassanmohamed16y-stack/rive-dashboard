import apiClient from "./apiClient";
import { isRouteNotFound } from "./aliasFallback";

export interface Workflow {
  id: string;
  name: string;
  description?: string;
  trigger?: string;
  action?: string;
  enabled?: boolean;
  isActive?: boolean;
  active?: boolean;
  trustLevel?: "auto_execute" | "requires_approval" | "suggestion_only" | string;
  trust_level?: string;
  lastRun?: string;
  lastExecutedAt?: string;
  createdAt?: string;
  created_at?: string;
}

export interface AutomationRun {
  id: string;
  workflowId?: string;
  workflow_id?: string;
  workflowName?: string;
  workflow_name?: string;
  status: "success" | "failed" | "pending" | "completed" | string;
  trigger?: string;
  details?: string;
  executedAt?: string;
  createdAt?: string;
  created_at?: string;
}

export interface PendingApproval {
  id: string;
  workflowId?: string;
  workflow_id?: string;
  workflowName?: string;
  workflow_name?: string;
  action: string;
  details?: string;
  requestedBy?: string;
  requested_by?: string;
  createdAt?: string;
  created_at?: string;
}

/**
 * جلب قائمة سيناريوهات الأتمتة (GET /api/v1/admin/automation/workflows أو /automation/workflows)
 */
export const getWorkflows = async (): Promise<Workflow[]> => {
  try {
    const response = await apiClient.get("/api/v1/admin/automation/workflows");
    const data = response.data;
    if (Array.isArray(data)) return data;
    if (data?.workflows) return data.workflows;
    if (data?.data) return data.data;
    return [];
  } catch {
    const response = await apiClient.get("/api/v1/automation/workflows");
    if (Array.isArray(response.data)) return response.data;
    if (response.data?.workflows) return response.data.workflows;
    if (response.data?.data) return response.data.data;
    return [];
  }
};

/**
 * تبديل حالة تفعيل السيناريو (PATCH /api/v1/admin/automation/workflows/:id/toggle {isActive?})
 */
export const toggleWorkflow = async (id: string, enabled?: boolean): Promise<Workflow> => {
  const payload = enabled !== undefined ? { isActive: enabled } : {};
  try {
    const response = await apiClient.patch(
      `/api/v1/admin/automation/workflows/${encodeURIComponent(id)}/toggle`,
      payload,
    );
    return response.data?.workflow || response.data?.data || response.data;
  } catch (error) {
    if (!isRouteNotFound(error)) throw error;
    const response = await apiClient.patch(`/api/v1/automation/workflows/${encodeURIComponent(id)}/toggle`, payload);
    return response.data?.workflow || response.data?.data || response.data;
  }
};

/**
 * تحديث مستوى الثقة بالسيناريو (PATCH /api/v1/admin/automation/workflows/:id/trust-level {trustLevel})
 */
export const updateTrustLevel = async (id: string, trustLevel: string): Promise<Workflow> => {
  const payload = { trustLevel };
  try {
    const response = await apiClient.patch(
      `/api/v1/admin/automation/workflows/${encodeURIComponent(id)}/trust-level`,
      payload,
    );
    return response.data?.workflow || response.data?.data || response.data;
  } catch (error) {
    if (!isRouteNotFound(error)) throw error;
    const response = await apiClient.patch(
      `/api/v1/automation/workflows/${encodeURIComponent(id)}/trust-level`,
      payload,
    );
    return response.data?.workflow || response.data?.data || response.data;
  }
};

/**
 * جلب سجل التشغيل الأخير للأتمتة (GET /api/v1/admin/automation/runs أو /automation/runs)
 */
export const getAutomationRuns = async (): Promise<AutomationRun[]> => {
  try {
    const response = await apiClient.get("/api/v1/admin/automation/runs");
    const data = response.data;
    if (Array.isArray(data)) return data;
    if (data?.runs) return data.runs;
    if (data?.data) return data.data;
    return [];
  } catch {
    const response = await apiClient.get("/api/v1/automation/runs");
    if (Array.isArray(response.data)) return response.data;
    if (response.data?.runs) return response.data.runs;
    if (response.data?.data) return response.data.data;
    return [];
  }
};

/**
 * جلب قائمة الموافقات المعلقة (GET /api/v1/admin/automation/pending-approvals)
 */
export const getPendingApprovals = async (): Promise<PendingApproval[]> => {
  try {
    const response = await apiClient.get("/api/v1/admin/automation/pending-approvals");
    const data = response.data;
    if (Array.isArray(data)) return data;
    if (data?.pendingApprovals) return data.pendingApprovals;
    if (data?.pending_approvals) return data.pending_approvals;
    if (data?.data) return data.data;
    return [];
  } catch {
    const response = await apiClient.get("/api/v1/automation/pending-approvals");
    if (Array.isArray(response.data)) return response.data;
    if (response.data?.pendingApprovals) return response.data.pendingApprovals;
    if (response.data?.data) return response.data.data;
    return [];
  }
};

/**
 * الموافقة على إجراء معلق (POST /api/v1/admin/automation/pending-approvals/:id/approve)
 */
export const approvePendingAction = async (id: string): Promise<void> => {
  try {
    await apiClient.post(`/api/v1/admin/automation/pending-approvals/${encodeURIComponent(id)}/approve`);
  } catch (error) {
    if (!isRouteNotFound(error)) throw error;
    await apiClient.post(`/api/v1/automation/pending-approvals/${encodeURIComponent(id)}/approve`);
  }
};

/**
 * رفض إجراء معلق (POST /api/v1/admin/automation/pending-approvals/:id/reject)
 */
export const rejectPendingAction = async (id: string): Promise<void> => {
  try {
    await apiClient.post(`/api/v1/admin/automation/pending-approvals/${encodeURIComponent(id)}/reject`);
  } catch (error) {
    if (!isRouteNotFound(error)) throw error;
    await apiClient.post(`/api/v1/automation/pending-approvals/${encodeURIComponent(id)}/reject`);
  }
};
