import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import * as pushApi from "../api/pushApi";
import TodaySalesCard from "./TodaySalesCard";
import OrderProfitCard from "./OrderProfitCard";
import { getFontSize, setFontSize } from "../utils/fontSize";

vi.mock("../api/pushApi");

describe("report cards", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows today sales with the goal progress", async () => {
    vi.mocked(pushApi.getTodaySales).mockResolvedValue({
      date: "2026-11-05",
      revenue: 2500,
      orders: 4,
      target: 5000,
      progressPercent: 50,
    });
    render(<TodaySalesCard />);
    await waitFor(() => expect(screen.getByTestId("today-sales")).toBeInTheDocument());
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
  });

  it("says the profit is not calculated when a cost is missing", async () => {
    vi.mocked(pushApi.getOrderProfit).mockResolvedValue({
      revenue: 900,
      cost: 150,
      profit: null,
      marginPercent: null,
      missingCostProducts: ["Set"],
    });
    render(<OrderProfitCard orderId="o1" />);
    await waitFor(() => expect(screen.getByTestId("order-profit")).toHaveTextContent("Set"));
    expect(pushApi.getOrderProfit).toHaveBeenCalledWith("o1");
  });

  it("hides the cards when the server answers with something unexpected", async () => {
    vi.mocked(pushApi.getOrderProfit).mockResolvedValue({} as never);
    vi.mocked(pushApi.getTodaySales).mockResolvedValue([] as never);
    const { container } = render(
      <>
        <OrderProfitCard orderId="o1" />
        <TodaySalesCard />
      </>,
    );
    await waitFor(() => expect(pushApi.getTodaySales).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it("remembers the text size", () => {
    setFontSize("large");
    expect(getFontSize()).toBe("large");
    expect(document.documentElement.style.fontSize).toBe("18px");
    setFontSize("normal");
  });
});
