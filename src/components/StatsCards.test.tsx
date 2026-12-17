import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import React from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import StatsCards from "./StatsCards";
import { directionOf } from "../utils/direction";
import * as statsApi from "../api/statsApi";
import { cairoDayEndIso, cairoDayStartIso } from "../utils/cairoDay";

vi.mock("../api/statsApi", async () => {
  const actual = await vi.importActual<typeof import("../api/statsApi")>("../api/statsApi");
  return { ...actual, getDashboardKpis: vi.fn() };
});

const m = (
  current: number | null,
  previous: number | null,
  changePct: number | null,
  values: Array<number | null> = [1, 2, 3],
) => ({
  current,
  previous,
  changePct,
  series: values.map((value, i) => ({ date: `2026-12-1${i}`, value })),
});
const base = (over: Partial<Record<statsApi.KpiKey, statsApi.KpiMetric>> = {}) =>
  ({
    timeZone: "Africa/Cairo",
    period: "7d",
    from: "2026-12-10",
    to: "2026-12-16",
    days: 7,
    previous: { from: "2026-12-03", to: "2026-12-09" },
    metrics: {
      revenue: m(1200.5, 1000, 20.1),
      orders: m(10, 10, 0),
      averageOrderValue: m(120.05, 150, -20),
      newCustomers: m(3, 0, null),
      cancelledRate: m(10, 5, 100),
      lowStock: { current: 4, previous: null, changePct: null, series: [] },
      ...over,
    },
  }) as statsApi.DashboardKpis;

const Where = () => {
  const l = useLocation();
  return <div data-testid="where">{l.pathname + l.search}</div>;
};
const show = () =>
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<StatsCards period="7d" />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

describe("D1 StatsCards", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows skeletons first, then the six cards", async () => {
    vi.mocked(statsApi.getDashboardKpis).mockResolvedValue(base());
    show();
    expect(screen.getByTestId("stats-cards-loading")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("stats-cards")).toBeInTheDocument());
    for (const id of ["revenue", "orders", "aov", "new-customers", "cancelled", "low-stock"])
      expect(screen.getByTestId(`card-${id}`)).toBeInTheDocument();
  });

  it("R1: for today the caption says the comparison is with the same hours of yesterday", async () => {
    vi.mocked(statsApi.getDashboardKpis).mockResolvedValue({
      ...base(),
      period: "today",
      previous: { from: "2026-12-15", to: "2026-12-15", until: "13:00:00" },
    });
    show();
    await waitFor(() => screen.getByTestId("stats-cards"));
    expect(screen.getByTestId("card-revenue")).toHaveTextContent(/نفس الساعات من أمس|same hours of yesterday/);
  });

  it("R1: other periods keep the plain previous-period caption", async () => {
    vi.mocked(statsApi.getDashboardKpis).mockResolvedValue(base());
    show();
    await waitFor(() => screen.getByTestId("stats-cards"));
    expect(screen.getByTestId("card-revenue")).not.toHaveTextContent(/نفس الساعات من أمس|same hours of yesterday/);
  });

  it("badge directions: up green, down red, flat grey, none = dash; for the cancelled rate a rise is red", async () => {
    vi.mocked(statsApi.getDashboardKpis).mockResolvedValue(base());
    show();
    await waitFor(() => screen.getByTestId("stats-cards"));
    const dir = (id: string) => screen.getByTestId(`${id}-badge`).getAttribute("data-direction");
    expect(dir("card-revenue")).toBe("up");
    expect(screen.getByTestId("card-revenue-badge").className).toMatch(/3E6B4B/);
    expect(dir("card-aov")).toBe("down");
    expect(screen.getByTestId("card-aov-badge").className).toMatch(/A94438/);
    expect(dir("card-orders")).toBe("flat");
    expect(screen.getByTestId("card-orders-badge").className).toMatch(/786556/);
    expect(dir("card-new-customers")).toBe("none"); // previous period had 0: no fake growth
    expect(screen.getByTestId("card-new-customers-badge")).toHaveTextContent("—");
    expect(dir("card-cancelled")).toBe("up");
    expect(screen.getByTestId("card-cancelled-badge").className).toMatch(/A94438/); // up is bad here
    expect(dir("card-low-stock")).toBe("none");
  });

  it("directionOf never turns NaN / Infinity / null into growth", () => {
    expect(directionOf(null)).toBe("none");
    expect(directionOf(NaN)).toBe("none");
    expect(directionOf(Infinity)).toBe("none");
    expect(directionOf(0)).toBe("flat");
    expect(directionOf(0.1)).toBe("up");
    expect(directionOf(-0.1)).toBe("down");
  });

  it("no orders at all: dashes and a caption, not zeros as growth", async () => {
    vi.mocked(statsApi.getDashboardKpis).mockResolvedValue(
      base({
        revenue: m(0, 0, null, [0, 0, 0]),
        orders: m(0, 0, null, [0, 0, 0]),
        averageOrderValue: m(null, null, null, [null, null, null]),
        cancelledRate: m(null, null, null, [null, null, null]),
      }),
    );
    show();
    await waitFor(() => screen.getByTestId("stats-cards"));
    expect(screen.getByTestId("card-aov-value")).toHaveTextContent("—");
    expect(screen.getByTestId("card-cancelled-value")).toHaveTextContent("—");
    expect(screen.getByTestId("card-orders-badge").getAttribute("data-direction")).toBe("none");
    expect(screen.getAllByText(/No orders in this period yet|لا توجد طلبات في هذه الفترة بعد/).length).toBeGreaterThan(
      0,
    );
  });

  it("tapping a card opens the matching list for the same Cairo days", async () => {
    vi.mocked(statsApi.getDashboardKpis).mockResolvedValue(base());
    show();
    await waitFor(() => screen.getByTestId("stats-cards"));
    const start = encodeURIComponent(cairoDayStartIso("2026-12-10"));
    const end = encodeURIComponent(cairoDayEndIso("2026-12-16"));
    fireEvent.click(screen.getByTestId("card-revenue"));
    expect(screen.getByTestId("where")).toHaveTextContent(`/dashboard/orders?startDate=${start}&endDate=${end}`);
  });

  it("other cards go to customers, stock and the cancelled orders list", async () => {
    vi.mocked(statsApi.getDashboardKpis).mockResolvedValue(base());
    const { unmount } = show();
    await waitFor(() => screen.getByTestId("stats-cards"));
    expect(screen.getByTestId("card-new-customers")).toHaveAttribute("href", "/dashboard/customers");
    expect(screen.getByTestId("card-low-stock")).toHaveAttribute("href", "/dashboard/stock");
    expect(screen.getByTestId("card-cancelled").getAttribute("href")).toMatch(
      /^\/dashboard\/orders\?status=cancelled&startDate=/,
    );
    unmount();
  });

  it("an API error is an error state with retry, not zeros", async () => {
    vi.mocked(statsApi.getDashboardKpis).mockRejectedValueOnce(new Error("x")).mockResolvedValue(base());
    show();
    await waitFor(() => screen.getByTestId("stats-cards-error"));
    expect(screen.queryByTestId("card-revenue")).toBeNull();
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => screen.getByTestId("card-revenue"));
  });
});

describe("cairoDay instants", () => {
  it("winter (UTC+2) and summer (UTC+3) day starts and ends", () => {
    expect(cairoDayStartIso("2026-01-10")).toBe("2026-01-09T22:00:00.000Z");
    expect(cairoDayEndIso("2026-01-10")).toBe("2026-01-10T21:59:59.999Z");
    expect(cairoDayStartIso("2026-07-10")).toBe("2026-07-09T21:00:00.000Z");
    expect(cairoDayEndIso("2026-07-10")).toBe("2026-07-10T20:59:59.999Z");
  });
  it("the daylight-saving day is 23 hours long (Friday 2025-04-25)", () => {
    const ms =
      new Date(cairoDayEndIso("2025-04-25")).getTime() - new Date(cairoDayStartIso("2025-04-25")).getTime() + 1;
    expect(ms / 3_600_000).toBe(23);
  });
});
