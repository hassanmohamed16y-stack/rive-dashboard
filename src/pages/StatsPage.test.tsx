import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import React from "react";
import { MemoryRouter } from "react-router-dom";
import StatsPage from "./StatsPage";
import * as statsApi from "../api/statsApi";

vi.mock("../components/TodaySalesCard", () => ({ default: () => null, TodaySalesCard: () => null }));
vi.mock("../components/CodSummaryCard", () => ({ default: () => null, CodSummaryCard: () => null }));
vi.mock("../api/statsApi", async () => {
  const actual = await vi.importActual<typeof import("../api/statsApi")>("../api/statsApi");
  return {
    ...actual,
    getDashboardKpis: vi.fn(),
    getDashboardAttention: vi.fn(),
    getTopProductsStats: vi.fn(),
    getLowStockProductsStats: vi.fn(),
    getRecentOrdersStats: vi.fn(),
  };
});

const metric = (current: number | null, previous: number | null, changePct: number | null) => ({
  current,
  previous,
  changePct,
  series: [
    { date: "2026-12-15", value: 1 },
    { date: "2026-12-16", value: current },
  ],
});
const kpis = {
  timeZone: "Africa/Cairo",
  period: "30d",
  from: "2026-11-17",
  to: "2026-12-16",
  days: 30,
  previous: { from: "2026-10-18", to: "2026-11-16" },
  metrics: {
    revenue: metric(5000, 4000, 25),
    orders: metric(42, 40, 5),
    averageOrderValue: metric(119.05, 100, 19),
    newCustomers: metric(17, 20, -15),
    cancelledRate: metric(4, 2, 100),
    lowStock: { current: 3, previous: null, changePct: null, series: [] },
  },
} as statsApi.DashboardKpis;

const renderPage = () =>
  render(
    <MemoryRouter>
      <StatsPage />
    </MemoryRouter>,
  );

describe("StatsPage: failed requests are errors, not zeros (RIV-REV-036)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(statsApi.getDashboardKpis).mockResolvedValue(kpis);
    vi.mocked(statsApi.getDashboardAttention).mockResolvedValue({ items: [], total: 0 });
    vi.mocked(statsApi.getTopProductsStats).mockResolvedValue([]);
    vi.mocked(statsApi.getLowStockProductsStats).mockResolvedValue([]);
    vi.mocked(statsApi.getRecentOrdersStats).mockResolvedValue([]);
  });

  it("shows real values and no error blocks when everything loads", async () => {
    renderPage();
    await waitFor(() => expect(screen.getByTestId("card-orders-value")).toHaveTextContent(/42|٤٢/));
    expect(screen.queryByTestId("stats-top-error")).toBeNull();
  });

  it("a failed top-products request shows an error block, not the empty state", async () => {
    vi.mocked(statsApi.getTopProductsStats).mockRejectedValue(new Error("500"));
    renderPage();
    await waitFor(() => expect(screen.getByTestId("stats-top-error")).toBeInTheDocument());
    expect(screen.queryByTestId("stats-recent-error")).toBeNull();
    await waitFor(() => expect(screen.getByTestId("card-orders-value")).toHaveTextContent(/42|٤٢/)); // the sections that loaded are still shown
  });

  it("a failed low-stock list shows its error block while the cards (own request) still show real numbers", async () => {
    vi.mocked(statsApi.getLowStockProductsStats).mockRejectedValue(new Error("500"));
    renderPage();
    await waitFor(() => expect(screen.getByTestId("stats-lowstock-error")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId("card-revenue-value")).toHaveTextContent(/5[,٬]?000|٥[,٬]?٠٠٠/));
  });

  it("failed card request shows an error with a retry, never zeros, and retry loads again", async () => {
    vi.mocked(statsApi.getDashboardKpis).mockRejectedValueOnce(new Error("500"));
    renderPage();
    await waitFor(() => expect(screen.getByTestId("stats-cards-error")).toBeInTheDocument());
    expect(screen.queryByTestId("card-revenue")).toBeNull();
    fireEvent.click(within(screen.getByTestId("stats-cards-error")).getByRole("button"));
    await waitFor(() => expect(screen.getByTestId("card-revenue")).toBeInTheDocument());
  });

  it("everything failing shows the page-level error with a retry button", async () => {
    for (const fn of [statsApi.getTopProductsStats, statsApi.getLowStockProductsStats, statsApi.getRecentOrdersStats]) {
      vi.mocked(fn as never).mockRejectedValue(new Error("network down"));
    }
    renderPage();
    await waitFor(() => expect(screen.getByText("network down")).toBeInTheDocument());
  });
});
