import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import { getAbandonedCarts } from "./abandonedCartsApi";

vi.mock("./apiClient", () => ({
  default: {
    get: vi.fn(),
  },
}));

describe("abandonedCartsApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches abandoned carts with pagination and inactivityMinutes query filter", async () => {
    const mockCarts = [
      { id: "cart-1", customerEmail: "test@example.com", items: [{ name: "فستان", quantity: 1, price: 500 }] },
    ];
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: { carts: mockCarts, total: 1, page: 1, totalPages: 1 },
    });

    const result = await getAbandonedCarts(1, 10, 1440);
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/carts/abandoned", {
      params: { page: 1, limit: 10, inactivityMinutes: 1440 },
    });
    expect(result.carts[0]).toMatchObject(mockCarts[0]);
    expect(result.total).toBe(1);
  });

  it("maps the backend shape (customer, phone, lastActivityAt)", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: {
        data: [
          {
            id: "c1",
            customer: { fullName: "Mona", email: "mona@example.com" },
            customerPhone: "01012345678",
            lastActivityAt: "2026-11-05T10:00:00Z",
            items: [],
          },
        ],
        meta: { total: 1 },
      },
    });
    const result = await getAbandonedCarts(1, 10, 30);
    expect(result.carts[0]).toMatchObject({
      customerName: "Mona",
      customerEmail: "mona@example.com",
      customerPhone: "01012345678",
      lastActiveAt: "2026-11-05T10:00:00Z",
    });
    expect(result.total).toBe(1);
  });
});
