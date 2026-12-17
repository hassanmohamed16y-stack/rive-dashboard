import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ToastProvider } from "../components/Toast";
import ProductsPage from "./ProductsPage";
import OrdersPage from "./OrdersPage";
import { CouponsPage } from "./CouponsPage";
import ReviewsPage from "./ReviewsPage";

/**
 * P2d-8 (3.9 PR2): write / export controls follow the same permission key the backend enforces,
 * so a user who can only view never sees a button that always answers 403.
 */
const perms = vi.hoisted(() => ({ allowed: new Set<string>() }));

vi.mock("../context/RoleContext", () => ({
  useRole: () => ({
    hasPermission: (k: string) => perms.allowed.has(k),
    isFullAdmin: false,
    currentRole: "custom_role",
  }),
}));
vi.mock("../context/OrdersNotificationContext", () => ({
  useOrdersNotification: () => ({ markOrdersAsSeen: vi.fn() }),
}));
vi.mock("../api/alertsApi", async (orig) => {
  const actual = await orig<typeof import("../api/alertsApi")>();
  return { ...actual, getAlertSettings: vi.fn().mockResolvedValue(actual.DEFAULT_ALERT_SETTINGS) };
});
vi.mock("../api/productsApi", () => ({
  getProducts: vi.fn().mockResolvedValue({ products: [], total: 0, page: 1, totalPages: 1 }),
  createProduct: vi.fn(),
  updateProduct: vi.fn(),
  deleteProduct: vi.fn(),
  importProductsExcel: vi.fn(),
  exportProductsExcel: vi.fn(),
  reorderProducts: vi.fn(),
  getProductPriceHistory: vi.fn().mockResolvedValue([]),
  getProductsEndpoint: vi.fn().mockReturnValue("/api/v1/admin/products"),
}));
vi.mock("../api/ordersApi", async (orig) => {
  const actual = await orig<typeof import("../api/ordersApi")>();
  return {
    ...actual,
    getOrders: vi.fn().mockResolvedValue({
      orders: [
        {
          id: "o1",
          orderNumber: "#1",
          customer: { name: "أحمد", phone: "010" },
          status: "pending",
          paymentStatus: "pending",
          items: [],
          totalAmount: 100,
          createdAt: "2026-03-01T10:00:00Z",
        },
      ],
      totalPages: 1,
      totalCount: 1,
    }),
  };
});
vi.mock("../api/couponsApi", async (orig) => {
  const actual = await orig<typeof import("../api/couponsApi")>();
  return {
    ...actual,
    getCoupons: vi.fn().mockResolvedValue({
      coupons: [{ id: "c1", code: "SALE10", type: "PERCENTAGE", value: 10, isActive: true, usedCount: 0 }],
      total: 1,
      isFallback: false,
    }),
  };
});
vi.mock("../api/reviewsApi", async (orig) => {
  const actual = await orig<typeof import("../api/reviewsApi")>();
  return {
    ...actual,
    getAdminReviews: vi.fn().mockResolvedValue({
      reviews: [
        {
          id: "r1",
          rating: 4,
          comment: "جميل",
          isApproved: false,
          createdAt: "2026-03-01T10:00:00Z",
          user: { name: "س" },
        },
      ],
      meta: { total: 1, page: 1, totalPages: 1 },
    }),
  };
});

const wrap = (ui: React.ReactElement) =>
  render(
    <MemoryRouter>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  );

beforeEach(() => {
  perms.allowed = new Set(["products.view", "orders.view", "coupons.view", "reviews.view"]);
});

describe("P3-9 P2d-8 products", () => {
  it("a view-only user sees no import / export / add controls", async () => {
    wrap(<ProductsPage />);
    await waitFor(() => expect(screen.queryByText("استيراد Excel")).toBeNull());
    expect(screen.queryByText("Excel")).toBeNull();
    expect(screen.queryByText("إضافة منتج جديد")).toBeNull();
  });
  it("with the matching keys the controls are there", async () => {
    perms.allowed = new Set(["products.view", "products.import", "products.export", "products.create"]);
    wrap(<ProductsPage />);
    expect(await screen.findByText("استيراد Excel")).toBeInTheDocument();
    expect(screen.getByText("Excel")).toBeInTheDocument();
    expect(screen.getByText("إضافة منتج جديد")).toBeInTheDocument();
  });
});

describe("P3-9 P2d-8 orders", () => {
  it("export buttons need orders.export", async () => {
    wrap(<OrdersPage />);
    await screen.findByText("#1");
    expect(screen.queryByText("CSV")).toBeNull();
    expect(screen.queryByText("XLSX")).toBeNull();
  });
  it("export buttons show with orders.export", async () => {
    perms.allowed.add("orders.export");
    wrap(<OrdersPage />);
    await screen.findByText("#1");
    expect(screen.getByText("CSV")).toBeInTheDocument();
    expect(screen.getByText("XLSX")).toBeInTheDocument();
  });
  it("the bulk status bar needs orders.update_status", async () => {
    wrap(<OrdersPage />);
    await screen.findByText("#1");
    fireEvent.click(screen.getAllByRole("checkbox")[1]);
    expect(screen.queryByText(/اختر الحالة الجديدة/)).toBeNull();
  });
  it("the bulk status bar shows with orders.update_status", async () => {
    perms.allowed.add("orders.update_status");
    wrap(<OrdersPage />);
    await screen.findByText("#1");
    fireEvent.click(screen.getAllByRole("checkbox")[1]);
    expect(await screen.findByText(/اختر الحالة الجديدة/)).toBeInTheDocument();
  });
});

describe("P3-9 P2d-8 coupons", () => {
  it("the on/off toggle needs coupons.edit", async () => {
    wrap(<CouponsPage />);
    await screen.findByText("SALE10");
    expect(screen.queryByText("إيقاف")).toBeNull();
  });
  it("shows the toggle with coupons.edit", async () => {
    perms.allowed.add("coupons.edit");
    wrap(<CouponsPage />);
    expect(await screen.findByText("إيقاف")).toBeInTheDocument();
  });
});

describe("P3-9 P2d-8 reviews", () => {
  it("approve needs reviews.edit", async () => {
    wrap(<ReviewsPage />);
    await screen.findByText("جميل");
    expect(screen.queryByText("اعتماد")).toBeNull();
  });
  it("shows approve with reviews.edit", async () => {
    perms.allowed.add("reviews.edit");
    wrap(<ReviewsPage />);
    expect(await screen.findByText("اعتماد")).toBeInTheDocument();
  });
});

describe("P3-9 P2d-18 bulk status change is capped", () => {
  it("more than 50 selected orders is refused with a message and no confirmation dialog", async () => {
    const orders = Array.from({ length: 51 }, (_, i) => ({
      id: `o${i}`,
      orderNumber: `#${i + 100}`,
      customer: { name: "س", phone: "010" },
      status: "pending",
      paymentStatus: "pending",
      items: [],
      totalAmount: 10,
      createdAt: "2026-03-01T10:00:00Z",
    }));
    const { getOrders } = await import("../api/ordersApi");
    vi.mocked(getOrders).mockResolvedValueOnce({ orders, totalPages: 1, totalCount: 51 } as never);
    perms.allowed.add("orders.update_status");
    wrap(<OrdersPage />);
    await screen.findByText("#100");
    fireEvent.click(screen.getAllByRole("checkbox")[0]); // select all
    const apply = (await screen.findByText(/اختر الحالة الجديدة/))
      .closest("div")!
      .parentElement!.querySelector("button.btn-primary")!;
    fireEvent.click(apply);
    expect(await screen.findByText(/الحد الأقصى لتغيير الحالة الجماعي 50/)).toBeInTheDocument();
  });
});

describe("P3-9 P2d-16 a review without a rating is not shown as 5 stars", () => {
  it("shows a dash instead of (5)", async () => {
    const { getAdminReviews } = await import("../api/reviewsApi");
    vi.mocked(getAdminReviews).mockResolvedValueOnce({
      reviews: [
        { id: "r9", comment: "بلا تقييم", isApproved: true, createdAt: "2026-03-01T10:00:00Z", user: { name: "س" } },
      ],
      meta: { total: 1, page: 1, totalPages: 1 },
    } as never);
    wrap(<ReviewsPage />);
    await screen.findByText("بلا تقييم");
    expect(screen.queryByText("(5)")).toBeNull();
  });
});
