/** P4-NEW-7: the global search asks for orders only when the role has orders.view. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import GlobalSearch from "./GlobalSearch";
import { getProducts } from "../api/productsApi";
import { getOrders } from "../api/ordersApi";
import { getCoupons } from "../api/couponsApi";

vi.mock("../api/productsApi", () => ({ getProducts: vi.fn() }));
vi.mock("../api/ordersApi", () => ({ getOrders: vi.fn() }));
vi.mock("../api/couponsApi", () => ({ getCoupons: vi.fn() }));
const perms = vi.hoisted(() => ({ current: [] as string[] }));
vi.mock("../context/RoleContext", () => ({
  useRole: () => ({ hasPermission: (k: string) => perms.current.includes(k) }),
}));

async function search() {
  render(
    <MemoryRouter>
      <GlobalSearch />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "قميص" } });
  await waitFor(() => expect(getProducts).toHaveBeenCalled());
}

describe("GlobalSearch background calls (P4-NEW-7)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProducts).mockResolvedValue({ products: [] } as never);
    vi.mocked(getOrders).mockResolvedValue({ orders: [] } as never);
    vi.mocked(getCoupons).mockResolvedValue({ coupons: [] } as never);
  });

  it("without orders.view it does not search orders", async () => {
    perms.current = ["products.view"];
    await search();
    expect(getOrders).not.toHaveBeenCalled();
  });

  it("with orders.view it does, as before", async () => {
    perms.current = ["orders.view"];
    await search();
    expect(getOrders).toHaveBeenCalledWith({ search: "قميص" });
  });
});
