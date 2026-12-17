import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import AuditLogPage from "./AuditLogPage";
import * as auditLogApi from "../api/auditLogApi";

vi.mock("../api/auditLogApi", () => ({
  getAuditLogs: vi.fn(),
}));

describe("AuditLogPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches and displays audit logs including system and admin entries", async () => {
    const mockLogsResponse: auditLogApi.AuditLogResponse = {
      items: [
        {
          id: "log-1",
          userId: "admin-1",
          action: "product.create",
          entityType: "Product",
          entityId: "prod-101",
          changes: { price: { old: null, new: 250 } },
          createdAt: "2026-09-27T14:30:00Z",
          user: {
            id: "admin-1",
            fullName: "أدمن التجربة",
            email: "admin@rive.com",
            role: "ADMIN",
          },
        },
        {
          id: "log-2",
          userId: null,
          action: "payment.reconciliation_mismatch",
          entityType: "Payment",
          entityId: "pay-202",
          changes: { status: { old: "pending", new: "failed" } },
          createdAt: "2026-09-27T15:00:00Z",
          user: null,
        },
      ],
      meta: {
        page: 1,
        limit: 20,
        total: 2,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      },
    };

    (auditLogApi.getAuditLogs as any).mockResolvedValueOnce(mockLogsResponse);

    render(<AuditLogPage />);

    expect(screen.getByText(/جاري تحميل سجلات النشاط/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("أدمن التجربة")).toBeInTheDocument();
      expect(screen.getByText("النظام (تلقائي)")).toBeInTheDocument();
    });

    expect(screen.getByText("إنشاء منتج")).toBeInTheDocument();
    expect(screen.getByText("عدم تطابق تسوية المدفوعات")).toBeInTheDocument();
    expect(screen.getByText("price: لا يوجد ← 250")).toBeInTheDocument();
  });

  it("triggers search when action input changes", async () => {
    const emptyResponse: auditLogApi.AuditLogResponse = {
      items: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0, hasNextPage: false, hasPrevPage: false },
    };

    (auditLogApi.getAuditLogs as any).mockResolvedValue(emptyResponse);

    render(<AuditLogPage />);

    await waitFor(() => {
      expect(auditLogApi.getAuditLogs).toHaveBeenCalledWith(expect.objectContaining({ page: 1 }));
    });

    const searchInput = screen.getByPlaceholderText(/ابحث باسم الإجراء/i);
    fireEvent.change(searchInput, { target: { value: "product.delete" } });

    await waitFor(() => {
      expect(auditLogApi.getAuditLogs).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "product.delete",
          page: 1,
        }),
      );
    });
  });

  it("displays error message when API call fails", async () => {
    const axiosError = {
      isAxiosError: true,
      response: { status: 403, data: { message: "غير مصرح لك بفرز السجلات" } },
    };

    (auditLogApi.getAuditLogs as any).mockRejectedValueOnce(axiosError);

    render(<AuditLogPage />);

    await waitFor(() => {
      expect(screen.getByText("غير مصرح لك بفرز السجلات")).toBeInTheDocument();
    });
  });
});
