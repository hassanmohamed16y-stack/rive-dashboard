import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import React from "react";
import { ToastProvider } from "../components/Toast";
import AutomationPage from "./AutomationPage";
import * as automationApi from "../api/automationApi";
import axios from "axios";

vi.mock("../api/automationApi", () => ({
  getWorkflows: vi.fn(),
  toggleWorkflow: vi.fn(),
  updateTrustLevel: vi.fn(),
  getAutomationRuns: vi.fn(),
  getPendingApprovals: vi.fn(),
  approvePendingAction: vi.fn(),
  rejectPendingAction: vi.fn(),
}));

// P2d-9: the page now reads automation.edit from the role context.
const roleState = vi.hoisted(() => ({ canEdit: true }));
vi.mock("../context/RoleContext", () => ({
  useRole: () => ({ hasPermission: (k: string) => (k === "automation.edit" ? roleState.canEdit : true) }),
}));

vi.mock("../components/automation/AgentLinkPanel", () => ({
  default: () => null,
  AgentLinkPanel: () => null,
}));

const mockWorkflows: automationApi.Workflow[] = [
  {
    id: "wf-1",
    name: "مزامنة طلبات المتجر",
    description: "مزامنة الطلبات مع شيت اكسل تلقائياً",
    trigger: "ORDER_CREATED",
    action: "SYNC_SHEETS",
    enabled: true,
    trustLevel: "auto_execute",
    lastRun: "2026-03-09T10:00:00Z",
  },
  {
    id: "wf-2",
    name: "تنبيه المخزون المنخفض",
    description: "إرسال بريد عند انخفاض الكمية عن الحد",
    trigger: "STOCK_LOW",
    action: "SEND_EMAIL",
    enabled: false,
    trustLevel: "approval_required",
    lastRun: "2026-03-08T15:30:00Z",
  },
];

const mockRuns: automationApi.AutomationRun[] = [
  {
    id: "run-1",
    workflowId: "wf-1",
    workflowName: "مزامنة طلبات المتجر",
    status: "success",
    trigger: "ORDER_CREATED",
    details: "تمت المزامنة بنجاح",
    executedAt: new Date().toISOString(),
  },
];

const mockPending: automationApi.PendingApproval[] = [
  {
    id: "pa-1",
    workflowId: "wf-2",
    workflowName: "تعديل السعر التلقائي",
    action: "زيادة السعر بنسبة 5%",
    requestedBy: "أحمد علي",
    createdAt: new Date().toISOString(),
  },
];

beforeEach(() => {
  roleState.canEdit = true;
});

const renderComponent = () =>
  render(
    <ToastProvider>
      <AutomationPage />
    </ToastProvider>,
  );

describe("AutomationPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches and displays workflows, pending approvals, and runs on load", async () => {
    vi.mocked(automationApi.getWorkflows).mockResolvedValueOnce(mockWorkflows);
    vi.mocked(automationApi.getAutomationRuns).mockResolvedValueOnce(mockRuns);
    vi.mocked(automationApi.getPendingApprovals).mockResolvedValueOnce(mockPending);

    renderComponent();

    await waitFor(() => {
      expect(screen.getAllByText("مزامنة طلبات المتجر").length).toBeGreaterThan(0);
    });

    expect(screen.getByText("تنبيه المخزون المنخفض")).toBeInTheDocument();
    expect(screen.getByText("تعديل السعر التلقائي")).toBeInTheDocument();
    expect(screen.getByText("زيادة السعر بنسبة 5%")).toBeInTheDocument();
    expect(screen.getByText("تمت المزامنة بنجاح")).toBeInTheDocument();

    expect(screen.getByText("من أصل 2 سيناريو")).toBeInTheDocument();
  });

  it("RIV-REV-008: states that toggles and approvals are dashboard records, not live n8n control", async () => {
    vi.mocked(automationApi.getWorkflows).mockResolvedValueOnce(mockWorkflows);
    vi.mocked(automationApi.getAutomationRuns).mockResolvedValueOnce(mockRuns);
    vi.mocked(automationApi.getPendingApprovals).mockResolvedValueOnce(mockPending);
    renderComponent();
    const notice = await screen.findByTestId("automation-metadata-only-notice");
    expect(notice.textContent).toMatch(/n8n/);
  });

  it("handles workflow toggle action correctly", async () => {
    vi.mocked(automationApi.getWorkflows).mockResolvedValueOnce(mockWorkflows);
    vi.mocked(automationApi.getAutomationRuns).mockResolvedValueOnce([]);
    vi.mocked(automationApi.getPendingApprovals).mockResolvedValueOnce([]);
    vi.mocked(automationApi.toggleWorkflow).mockResolvedValueOnce({
      id: "wf-1",
      enabled: false,
    });

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("تنبيه المخزون المنخفض")).toBeInTheDocument();
    });

    const toggleBtn = screen.getByTitle("تعطيل السيناريو");
    fireEvent.click(toggleBtn);

    await waitFor(() => {
      expect(automationApi.toggleWorkflow).toHaveBeenCalledWith("wf-1", false);
    });
  });

  it("handles approving a pending action correctly", async () => {
    vi.mocked(automationApi.getWorkflows).mockResolvedValueOnce([]);
    vi.mocked(automationApi.getAutomationRuns).mockResolvedValueOnce([]);
    vi.mocked(automationApi.getPendingApprovals).mockResolvedValueOnce(mockPending);
    vi.mocked(automationApi.approvePendingAction).mockResolvedValueOnce(undefined);

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("تعديل السعر التلقائي")).toBeInTheDocument();
    });

    const approveBtn = screen.getByRole("button", { name: /موافقة/i });
    fireEvent.click(approveBtn);
    // P2d-9: approving runs the action, so it asks first (deliberate change to this test).
    expect(automationApi.approvePendingAction).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "تأكيد" }));

    await waitFor(() => {
      expect(automationApi.approvePendingAction).toHaveBeenCalledWith("pa-1");
    });
  });

  it("handles rejecting a pending action correctly", async () => {
    vi.mocked(automationApi.getWorkflows).mockResolvedValueOnce([]);
    vi.mocked(automationApi.getAutomationRuns).mockResolvedValueOnce([]);
    vi.mocked(automationApi.getPendingApprovals).mockResolvedValueOnce(mockPending);
    vi.mocked(automationApi.rejectPendingAction).mockResolvedValueOnce(undefined);

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("تعديل السعر التلقائي")).toBeInTheDocument();
    });

    const rejectBtn = screen.getByRole("button", { name: /رفض/i });
    fireEvent.click(rejectBtn);

    await waitFor(() => {
      expect(automationApi.rejectPendingAction).toHaveBeenCalledWith("pa-1");
    });
  });

  it("displays access denied message on 403 error", async () => {
    const error403 = new axios.AxiosError("Forbidden", "403", undefined, undefined, {
      status: 403,
      statusText: "Forbidden",
      data: { message: "Access denied" },
      headers: {},
      config: { headers: {} as any },
    });

    vi.mocked(automationApi.getWorkflows).mockRejectedValueOnce(error403);

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("غير مصرح لك بالوصول")).toBeInTheDocument();
    });

    expect(screen.getByText((content) => content.includes("automation.view"))).toBeInTheDocument();
  });

  describe("P3-6-P2d-9", () => {
    it("a user without automation.edit cannot change trust, toggle or decide on pending actions", async () => {
      roleState.canEdit = false;
      vi.mocked(automationApi.getWorkflows).mockResolvedValueOnce(mockWorkflows);
      vi.mocked(automationApi.getAutomationRuns).mockResolvedValueOnce([]);
      vi.mocked(automationApi.getPendingApprovals).mockResolvedValueOnce(mockPending);
      renderComponent();
      await screen.findByText("تنبيه المخزون المنخفض");
      for (const select of screen.getAllByRole("combobox")) expect(select).toBeDisabled();
      expect(screen.getByTitle("تعطيل السيناريو")).toBeDisabled();
      expect(screen.queryByRole("button", { name: /موافقة/i })).toBeNull();
      expect(screen.queryByRole("button", { name: /رفض/i })).toBeNull();
    });

    it("switching a workflow to full auto-execution needs a confirmation", async () => {
      vi.mocked(automationApi.getWorkflows).mockResolvedValueOnce(mockWorkflows);
      vi.mocked(automationApi.getAutomationRuns).mockResolvedValueOnce([]);
      vi.mocked(automationApi.getPendingApprovals).mockResolvedValueOnce([]);
      vi.mocked(automationApi.updateTrustLevel).mockResolvedValueOnce({ id: "wf-2" });
      renderComponent();
      await screen.findByText("تنبيه المخزون المنخفض");
      const selects = screen.getAllByRole("combobox");
      fireEvent.change(selects[1], { target: { value: "auto_execute" } });
      expect(automationApi.updateTrustLevel).not.toHaveBeenCalled();
      fireEvent.click(await screen.findByRole("button", { name: "تأكيد" }));
      await waitFor(() => expect(automationApi.updateTrustLevel).toHaveBeenCalledWith("wf-2", "auto_execute"));
    });

    it("cancelling the confirmation changes nothing", async () => {
      vi.mocked(automationApi.getWorkflows).mockResolvedValueOnce(mockWorkflows);
      vi.mocked(automationApi.getAutomationRuns).mockResolvedValueOnce([]);
      vi.mocked(automationApi.getPendingApprovals).mockResolvedValueOnce([]);
      renderComponent();
      await screen.findByText("تنبيه المخزون المنخفض");
      fireEvent.change(screen.getAllByRole("combobox")[1], { target: { value: "auto_execute" } });
      fireEvent.click(await screen.findByRole("button", { name: "إلغاء" }));
      expect(automationApi.updateTrustLevel).not.toHaveBeenCalled();
    });
  });
});
