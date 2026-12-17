import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import {
  getWorkflows,
  toggleWorkflow,
  updateTrustLevel,
  getAutomationRuns,
  getPendingApprovals,
  approvePendingAction,
  rejectPendingAction,
} from "./automationApi";

vi.mock("./apiClient", () => ({
  default: {
    get: vi.fn(),
    patch: vi.fn(),
    post: vi.fn(),
  },
}));

describe("automationApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getWorkflows", () => {
    it("returns array when data is directly an array", async () => {
      const mockWorkflows = [{ id: "wf-1", name: "Order Sync", enabled: true }];
      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockWorkflows });

      const result = await getWorkflows();
      expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/automation/workflows");
      expect(result).toEqual(mockWorkflows);
    });

    it("returns array when wrapped in workflows field", async () => {
      const mockWorkflows = [{ id: "wf-2", name: "Stock Alert", enabled: false }];
      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { workflows: mockWorkflows } });

      const result = await getWorkflows();
      expect(result).toEqual(mockWorkflows);
    });

    it("returns empty array on empty response", async () => {
      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: null });

      const result = await getWorkflows();
      expect(result).toEqual([]);
    });
  });

  describe("toggleWorkflow", () => {
    it("calls PATCH /api/v1/admin/automation/workflows/:id/toggle with enabled payload", async () => {
      const mockResponse = { id: "wf-1", enabled: false };
      vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: mockResponse });

      const result = await toggleWorkflow("wf-1", false);
      expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/admin/automation/workflows/wf-1/toggle", {
        isActive: false,
      });
      expect(result).toEqual(mockResponse);
    });
  });

  describe("updateTrustLevel", () => {
    it("calls PATCH /api/v1/admin/automation/workflows/:id/trust-level with trust level payload", async () => {
      const mockResponse = { id: "wf-1", trustLevel: "auto_execute" };
      vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: mockResponse });

      const result = await updateTrustLevel("wf-1", "auto_execute");
      expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/admin/automation/workflows/wf-1/trust-level", {
        trustLevel: "auto_execute",
      });
      expect(result).toEqual(mockResponse);
    });
  });

  describe("getAutomationRuns", () => {
    it("fetches runs array successfully", async () => {
      const mockRuns = [{ id: "run-1", status: "success" }];
      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { runs: mockRuns } });

      const result = await getAutomationRuns();
      expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/automation/runs");
      expect(result).toEqual(mockRuns);
    });
  });

  describe("getPendingApprovals", () => {
    it("fetches pending approvals array successfully", async () => {
      const mockPending = [{ id: "pa-1", action: "Price Increase" }];
      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { pendingApprovals: mockPending } });

      const result = await getPendingApprovals();
      expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/automation/pending-approvals");
      expect(result).toEqual(mockPending);
    });
  });

  describe("approvePendingAction & rejectPendingAction", () => {
    it("calls POST /api/v1/admin/automation/pending-approvals/:id/approve", async () => {
      vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { success: true } });

      await approvePendingAction("pa-101");
      expect(apiClient.post).toHaveBeenCalledWith("/api/v1/admin/automation/pending-approvals/pa-101/approve");
    });

    it("calls POST /api/v1/admin/automation/pending-approvals/:id/reject", async () => {
      vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { success: true } });

      await rejectPendingAction("pa-102");
      expect(apiClient.post).toHaveBeenCalledWith("/api/v1/admin/automation/pending-approvals/pa-102/reject");
    });
  });
});
