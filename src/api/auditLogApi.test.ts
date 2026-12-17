import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import { getAuditLogs } from "./auditLogApi";
import { translateAuditAction, translateEntityType, formatChangesDisplay } from "../utils/auditLogUtils";

vi.mock("./apiClient", () => ({
  default: {
    get: vi.fn(),
  },
}));

describe("auditLogApi & auditLogUtils", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getAuditLogs", () => {
    it("calls GET /api/v1/admin/audit-logs with correct query parameters", async () => {
      const mockResponse = {
        data: {
          items: [
            {
              id: "log-1",
              userId: "u-1",
              action: "product.create",
              entityType: "Product",
              entityId: "p-1",
              changes: { price: { old: null, new: 200 } },
              createdAt: "2026-09-27T10:00:00Z",
              user: { id: "u-1", fullName: "أحمد علي", email: "ahmed@rive.com", role: "ADMIN" },
            },
          ],
          meta: {
            page: 1,
            limit: 20,
            total: 1,
            totalPages: 1,
            hasNextPage: false,
            hasPrevPage: false,
          },
        },
      };

      (apiClient.get as any).mockResolvedValueOnce(mockResponse);

      const res = await getAuditLogs({
        page: 1,
        limit: 20,
        entityType: "Product",
        action: "product.create",
      });

      expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/audit-logs", {
        params: {
          page: 1,
          limit: 20,
          entityType: "Product",
          action: "product.create",
        },
      });

      expect(res.items).toHaveLength(1);
      expect(res.items[0].action).toBe("product.create");
      expect(res.meta.total).toBe(1);
    });

    it('omits entityType param when set to "all"', async () => {
      (apiClient.get as any).mockResolvedValueOnce({
        data: {
          items: [],
          meta: { page: 1, limit: 20, total: 0, totalPages: 0, hasNextPage: false, hasPrevPage: false },
        },
      });

      await getAuditLogs({ entityType: "all", page: 2 });

      expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/audit-logs", {
        params: {
          page: 2,
        },
      });
    });
  });

  describe("translateAuditAction", () => {
    it("translates known action keys to Arabic", () => {
      expect(translateAuditAction("product.create")).toBe("إنشاء منتج");
      expect(translateAuditAction("product.delete")).toBe("حذف منتج");
      expect(translateAuditAction("order.status-transition")).toBe("تحديث حالة الطلب");
    });

    it("returns the raw action string for unknown action keys without dropping records", () => {
      expect(translateAuditAction("custom.unknown.action")).toBe("custom.unknown.action");
    });
  });

  describe("translateEntityType", () => {
    it("translates known entity types to Arabic labels", () => {
      expect(translateEntityType("Product")).toBe("المنتجات");
      expect(translateEntityType("Order")).toBe("الطلبات");
    });

    it("returns raw string for unknown entity type", () => {
      expect(translateEntityType("CustomEntity")).toBe("CustomEntity");
    });
  });

  describe("formatChangesDisplay", () => {
    it('returns "-" for null or undefined changes', () => {
      expect(formatChangesDisplay(null)).toBe("-");
      expect(formatChangesDisplay(undefined)).toBe("-");
      expect(formatChangesDisplay({})).toBe("-");
    });

    it("formats nested old and new changes into readable text", () => {
      const changes = { price: { old: 150, new: 120 } };
      expect(formatChangesDisplay(changes)).toBe("price: 150 ← 120");
    });

    it("formats multiple property changes correctly", () => {
      const changes = {
        price: { old: 150, new: 120 },
        status: { old: "DRAFT", new: "ACTIVE" },
      };
      expect(formatChangesDisplay(changes)).toBe("price: 150 ← 120 | status: DRAFT ← ACTIVE");
    });

    it("formats top-level old and new object", () => {
      const changes = { old: "oldVal", new: "newVal" };
      expect(formatChangesDisplay(changes)).toBe("oldVal ← newVal");
    });

    it("always returns a primitive string and never an object to avoid React Error #31", () => {
      const changes = { complexObj: { a: 1, b: 2 } };
      const formatted = formatChangesDisplay(changes);
      expect(typeof formatted).toBe("string");
      expect(formatted).toContain('complexObj: {"a":1,"b":2}');
    });
  });
});
