import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import {
  getCustomersList,
  getCustomerByEmail,
  getCustomerOrders,
  normalizeBackendCustomer,
  type BackendCustomer,
} from "./customersApi";

vi.mock("./apiClient");

describe("customersApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("normalizeBackendCustomer", () => {
    it("normalizes raw backend customer data correctly", () => {
      const rawCustomer: BackendCustomer = {
        id: "cust-1",
        name: "Ahmed Hassan",
        email: "ahmed@example.com",
        phone: "01012345678",
        tier: "vip",
        totalSpent: 1500,
        currency: "EGP",
        createdAt: "2023-01-01T00:00:00.000Z",
      };

      const normalized = normalizeBackendCustomer(rawCustomer);
      expect(normalized.id).toBe("cust-1");
      expect(normalized.name).toBe("Ahmed Hassan");
      expect(normalized.email).toBe("ahmed@example.com");
      expect(normalized.phone).toBe("01012345678");
      expect(normalized.category.key).toBe("vip");
      expect(normalized.totalSpent).toBe(1500);
      expect(normalized.currency).toBe("EGP");
    });
  });

  describe("getCustomersList", () => {
    it("fetches list of customers from GET /api/v1/admin/customers", async () => {
      const mockBackendData = {
        items: [
          {
            id: "c1",
            firstName: "Mohamed",
            lastName: "Ali",
            email: "mohamed@example.com",
            tier: "new",
            totalOrdersCount: 1,
            totalSpent: 300,
          },
        ],
      };

      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockBackendData });

      const customers = await getCustomersList({ search: "Mohamed", tier: "NEW" });

      expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/customers", {
        params: {
          search: "Mohamed",
          tier: "NEW",
        },
      });
      expect(customers).toHaveLength(1);
      expect(customers[0].name).toBe("Mohamed Ali");
      expect(customers[0].email).toBe("mohamed@example.com");
      expect(customers[0].category.key).toBe("new");
    });

    it("filters out soft deleted customers", async () => {
      const mockBackendData = [
        {
          id: "c1",
          name: "Active User",
          email: "active@example.com",
        },
        {
          id: "c2",
          name: "Deleted User",
          email: "deleted@example.com",
          deletedAt: "2023-05-01T00:00:00.000Z",
        },
      ];

      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockBackendData });

      const customers = await getCustomersList();
      expect(customers).toHaveLength(1);
      expect(customers[0].id).toBe("c1");
    });
  });

  describe("getCustomerByEmail", () => {
    it("finds customer by searching list with email then fetches details by id and orders", async () => {
      const mockList = {
        items: [{ id: "c100", firstName: "Sara", lastName: "Ibrahim", email: "sara@example.com" }],
      };
      const mockCustomerDetail = {
        customer: {
          id: "c100",
          firstName: "Sara",
          lastName: "Ibrahim",
          email: "sara@example.com",
          phone: "01234567890",
        },
      };

      const mockOrders = [
        {
          id: "ord-1",
          orderNumber: "ORD-1001",
          status: "DELIVERED",
          totalAmount: 450,
          currency: "ج.م",
          createdAt: "2023-02-01T00:00:00.000Z",
        },
      ];

      vi.mocked(apiClient.get)
        .mockResolvedValueOnce({ data: mockList })
        .mockResolvedValueOnce({ data: mockCustomerDetail })
        .mockResolvedValueOnce({ data: mockOrders });

      const result = await getCustomerByEmail("sara@example.com");

      expect(apiClient.get).toHaveBeenNthCalledWith(1, "/api/v1/admin/customers", {
        params: { search: "sara@example.com", page: 1, limit: 10 },
      });
      expect(apiClient.get).toHaveBeenNthCalledWith(2, "/api/v1/admin/customers/c100");
      expect(apiClient.get).toHaveBeenNthCalledWith(3, "/api/v1/admin/customers/c100/orders");
      expect(result.name).toBe("Sara Ibrahim");
      expect(result.email).toBe("sara@example.com");
      expect(result.orders).toHaveLength(1);
      expect(result.orders[0].orderNumber).toBe("ORD-1001");
    });

    it("throws error when customer is not found", async () => {
      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { items: [] } });

      await expect(getCustomerByEmail("unknown@example.com")).rejects.toThrow(
        "تعذر العثور على العميل صاحب البريد الإلكتروني: unknown@example.com",
      );
    });
  });

  describe("getCustomerOrders", () => {
    it("fetches customer orders from GET /api/v1/admin/customers/:id/orders", async () => {
      const mockOrders = [{ id: "o1", orderNumber: "ORD-1", status: "PENDING", totalAmount: 100 }];

      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { orders: mockOrders } });

      const orders = await getCustomerOrders("cust-123");

      expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/customers/cust-123/orders");
      expect(orders).toEqual(mockOrders);
    });
  });

  describe("getCustomerActivity", () => {
    it("RIV-REV-018: reads the activity with limit + cursor and returns hasMore / nextCursor (no page numbers)", async () => {
      const { getCustomerActivity } = await import("./customersApi");
      const mockResponse = {
        data: [
          {
            id: "ord-1",
            type: "ORDER_PLACED",
            title: "Order #1001 placed",
            date: "2025-01-01T12:00:00Z",
            details: { orderNumber: "1001", totalAmount: 500, status: "COMPLETED" },
          },
        ],
        meta: { limit: 10, hasMore: true, nextCursor: "abc123" },
      };

      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockResponse });
      const first = await getCustomerActivity("cust-123", null, 10);
      expect(apiClient.get).toHaveBeenLastCalledWith("/api/v1/admin/customers/cust-123/activity", {
        params: { limit: 10 },
      });
      expect(first.data).toHaveLength(1);
      expect(first.data[0].type).toBe("ORDER_PLACED");
      expect(first.meta).toEqual({ limit: 10, hasMore: true, nextCursor: "abc123" });

      vi.mocked(apiClient.get).mockResolvedValueOnce({
        data: { data: [], meta: { limit: 10, hasMore: false, nextCursor: null } },
      });
      const next = await getCustomerActivity("cust-123", "abc123", 10);
      expect(apiClient.get).toHaveBeenLastCalledWith("/api/v1/admin/customers/cust-123/activity", {
        params: { limit: 10, cursor: "abc123" },
      });
      expect(next.meta.hasMore).toBe(false);
    });

    it("a response that says hasMore without a cursor is not trusted (no endless Next button)", async () => {
      const { getCustomerActivity } = await import("./customersApi");
      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { data: [], meta: { limit: 10, hasMore: true } } });
      expect((await getCustomerActivity("c", null, 10)).meta.hasMore).toBe(false);
    });
  });

  describe("blockCustomer, unblockCustomer, deleteCustomer", () => {
    it("blockCustomer sends PATCH to /api/v1/admin/customers/:id/block", async () => {
      const { blockCustomer } = await import("./customersApi");
      vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { success: true } });

      await blockCustomer("cust-123");

      expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/admin/customers/cust-123/block");
    });

    it("unblockCustomer sends PATCH to /api/v1/admin/customers/:id/unblock", async () => {
      const { unblockCustomer } = await import("./customersApi");
      vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { success: true } });

      await unblockCustomer("cust-123");

      expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/admin/customers/cust-123/unblock");
    });

    it("deleteCustomer sends DELETE to /api/v1/admin/customers/:id", async () => {
      const { deleteCustomer } = await import("./customersApi");
      vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: { success: true } });

      await deleteCustomer("cust-123");

      expect(apiClient.delete).toHaveBeenCalledWith("/api/v1/admin/customers/cust-123");
    });
  });
});
