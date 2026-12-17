import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect, vi } from "vitest";
import { GlobalSearch } from "./GlobalSearch";
import { OrderProfitCard } from "./OrderProfitCard";
import * as productsApi from "../api/productsApi";
import * as ordersApi from "../api/ordersApi";
import * as couponsApi from "../api/couponsApi";
import * as pushApi from "../api/pushApi";

vi.mock("../api/productsApi");
vi.mock("../api/ordersApi");
vi.mock("../api/couponsApi");
vi.mock("../api/pushApi");
vi.mock("../context/RoleContext", () => ({ useRole: () => ({ hasPermission: () => true }) }));

describe("P3-9 P2d-16 global search keeps working when one source fails", () => {
  it("orders are shown even though coupons answered 403", async () => {
    vi.mocked(productsApi.getProducts).mockResolvedValue({ products: [] } as never);
    vi.mocked(ordersApi.getOrders).mockResolvedValue({
      orders: [{ id: "o1", orderNumber: "#555", customerName: "ليلى", status: "pending", totalAmount: 10 }],
    } as never);
    vi.mocked(couponsApi.getCoupons).mockRejectedValue(new Error("403"));
    render(
      <MemoryRouter>
        <GlobalSearch />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "555" } });
    expect(await screen.findByText(/#555/)).toBeInTheDocument();
  });
});

describe("P3-9 P2d-16 profit card never invents a 0% margin", () => {
  it("shows no percentage when the server sent none", async () => {
    vi.mocked(pushApi.getOrderProfit).mockResolvedValue({
      revenue: 100,
      cost: 60,
      profit: 40,
      marginPercent: null,
      missingCostProducts: [],
    } as never);
    render(<OrderProfitCard orderId="o1" />);
    await waitFor(() => expect(screen.getByTestId("order-profit")).toBeInTheDocument());
    expect(screen.getByTestId("order-profit").textContent).not.toContain("(0%)");
  });
});
