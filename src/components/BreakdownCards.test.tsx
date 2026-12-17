import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import BreakdownCards from "./BreakdownCards";
import * as statsApi from "../api/statsApi";

vi.mock("../api/statsApi", async () => {
  const actual = await vi.importActual<typeof import("../api/statsApi")>("../api/statsApi");
  return { ...actual, getDashboardBreakdowns: vi.fn() };
});

const data = (over: Partial<statsApi.DashboardBreakdowns> = {}): statsApi.DashboardBreakdowns => ({
  period: "7d",
  previous: { from: "2026-12-03", to: "2026-12-09" },
  topProducts: [
    { key: "p1", label: "فستان حرير", current: 5, previous: 2, changePct: 150 },
    { key: "p2", label: "عباية", current: 2, previous: 4, changePct: -50 },
  ],
  topCities: [{ key: "Cairo", label: "Cairo", current: 550, previous: 0, changePct: null }],
  paymentSplit: [
    { key: "COD", label: "COD", current: 2, previous: 2, changePct: 0, sharePct: 66.7 },
    { key: "INSTAPAY", label: "INSTAPAY", current: 1, previous: 0, changePct: null, sharePct: 33.3 },
  ],
  today: { day: "2026-12-16", revenue: 300, orders: 2, lastOrderAt: "2026-12-16T10:30:00.000Z" },
  ...over,
});

describe("D4 BreakdownCards", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the lists with change arrows; a city with no previous shows a dash, not growth", async () => {
    vi.mocked(statsApi.getDashboardBreakdowns).mockResolvedValue(data());
    render(<BreakdownCards period="7d" />);
    await waitFor(() => screen.getByTestId("breakdowns"));
    const rows = screen.getAllByTestId("top-products-row");
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector("[data-direction]")?.getAttribute("data-direction")).toBe("up");
    expect(rows[1].querySelector("[data-direction]")?.getAttribute("data-direction")).toBe("down");
    expect(screen.getByTestId("top-cities-row").querySelector("[data-direction]")).toBeNull();
    expect(screen.getByTestId("payment-split").textContent).toMatch(/66[.,٫]7|٦٦[.,٫]٧/);
  });

  it("today at a glance shows revenue, orders and the last order time; with no orders a plain sentence", async () => {
    vi.mocked(statsApi.getDashboardBreakdowns).mockResolvedValue(data());
    const { unmount } = render(<BreakdownCards period="7d" />);
    await waitFor(() => screen.getByTestId("today-glance"));
    expect(screen.getByTestId("today-glance-last").textContent).toMatch(/12:30|١٢:٣٠/); // Cairo is UTC+2 in December
    unmount();
    vi.mocked(statsApi.getDashboardBreakdowns).mockResolvedValue(
      data({ today: { day: "2026-12-16", revenue: 0, orders: 0, lastOrderAt: null } }),
    );
    render(<BreakdownCards period="7d" />);
    await waitFor(() => screen.getByTestId("today-glance"));
    expect(screen.getByTestId("today-glance-last").textContent).toMatch(/لا طلبات|No orders/);
  });

  it("empty lists say so; a failed request shows nothing", async () => {
    vi.mocked(statsApi.getDashboardBreakdowns).mockResolvedValue(
      data({ topProducts: [], topCities: [], paymentSplit: [] }),
    );
    const { unmount } = render(<BreakdownCards period="7d" />);
    await waitFor(() => screen.getByTestId("breakdowns"));
    expect(screen.getAllByText(/لا توجد بيانات|No data/)).toHaveLength(3);
    unmount();
    vi.mocked(statsApi.getDashboardBreakdowns).mockRejectedValue(new Error("x"));
    const r = render(<BreakdownCards period="7d" />);
    await new Promise((res) => setTimeout(res, 20));
    expect(r.container.innerHTML).toBe("");
  });
});
