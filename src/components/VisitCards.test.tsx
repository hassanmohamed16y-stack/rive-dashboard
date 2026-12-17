import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import VisitCards from "./VisitCards";
import * as statsApi from "../api/statsApi";

vi.mock("../api/statsApi", async () => {
  const actual = await vi.importActual<typeof import("../api/statsApi")>("../api/statsApi");
  return { ...actual, getDashboardVisits: vi.fn() };
});

const m = (current: number | null, previous: number | null, changePct: number | null) => ({
  current,
  previous,
  changePct,
  series: [{ date: "2026-12-10", value: current }],
});
const data = (over: Partial<statsApi.DashboardVisits> = {}): statsApi.DashboardVisits => ({
  period: "7d",
  from: "2026-12-10",
  to: "2026-12-16",
  days: 7,
  previous: { from: "2026-12-03", to: "2026-12-09" },
  minVisitorsForRate: 100,
  enoughData: true,
  metrics: { visitors: m(305, 200, 52.5), pageViews: m(950, 400, 137.5), conversionRate: m(1.97, 2, -1.5) },
  ...over,
});
const show = () =>
  render(
    <MemoryRouter>
      <VisitCards period="7d" />
    </MemoryRouter>,
  );

describe("D3 VisitCards", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows skeletons, then visitors and the conversion rate with badges", async () => {
    vi.mocked(statsApi.getDashboardVisits).mockResolvedValue(data());
    show();
    expect(screen.getByTestId("visit-cards-loading")).toBeInTheDocument();
    await waitFor(() => screen.getByTestId("visit-cards"));
    expect(screen.getByTestId("card-visitors-badge").getAttribute("data-direction")).toBe("up");
    expect(screen.getByTestId("card-conversion-badge").getAttribute("data-direction")).toBe("down");
    expect(screen.getByTestId("card-conversion-value").textContent).toMatch(/1[.,٫]97|١[.,٫]٩٧/);
  });

  it("below the minimum of visitors there is NO rate, only 'not enough data'", async () => {
    vi.mocked(statsApi.getDashboardVisits).mockResolvedValue(
      data({
        enoughData: false,
        metrics: { visitors: m(5, null, null), pageViews: m(9, null, null), conversionRate: m(null, null, null) },
      }),
    );
    show();
    await waitFor(() => screen.getByTestId("visit-cards"));
    expect(screen.getByTestId("card-conversion-value").textContent).toBe("—");
    expect(screen.getByTestId("card-conversion").textContent).toMatch(/100/);
    expect(screen.getByTestId("card-conversion-badge").getAttribute("data-direction")).toBe("none");
  });

  it("for today there is no previous period to compare with", async () => {
    vi.mocked(statsApi.getDashboardVisits).mockResolvedValue(data({ period: "today", previous: null }));
    show();
    await waitFor(() => screen.getByTestId("visit-cards"));
    expect(screen.getByTestId("card-visitors").textContent).toMatch(/لا توجد فترة سابقة|no previous period/);
  });

  it("a failed request shows a quiet note, never zeros", async () => {
    vi.mocked(statsApi.getDashboardVisits).mockRejectedValue(new Error("x"));
    show();
    await waitFor(() => screen.getByTestId("visit-cards-error"));
    expect(screen.queryByTestId("card-visitors")).toBeNull();
  });
});
