import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import React from "react";
import { MemoryRouter } from "react-router-dom";
import AttentionBlock from "./AttentionBlock";
import * as statsApi from "../api/statsApi";

vi.mock("../api/statsApi", async () => {
  const actual = await vi.importActual<typeof import("../api/statsApi")>("../api/statsApi");
  return { ...actual, getDashboardAttention: vi.fn() };
});
const show = () =>
  render(
    <MemoryRouter>
      <AttentionBlock />
    </MemoryRouter>,
  );

describe("D2 AttentionBlock", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists only the groups with something waiting, each linking to its page, with the oldest waiting order", async () => {
    vi.mocked(statsApi.getDashboardAttention).mockResolvedValue({
      total: 7,
      items: [
        {
          key: "ordersAwaitingConfirmation",
          count: 3,
          url: "/dashboard/orders?status=pending",
          oldestAt: new Date(Date.now() - 5 * 3_600_000).toISOString(),
        },
        { key: "returnsOpen", count: 0, url: "/dashboard/returns" },
        { key: "lowStock", count: 4, url: "/dashboard/stock" },
      ],
    });
    show();
    await waitFor(() => screen.getByTestId("attention-block"));
    expect(screen.getByTestId("attention-ordersAwaitingConfirmation")).toHaveAttribute(
      "href",
      "/dashboard/orders?status=pending",
    );
    expect(screen.getByTestId("attention-ordersAwaitingConfirmation")).toHaveTextContent(/5|٥/);
    expect(screen.getByTestId("attention-lowStock")).toHaveAttribute("href", "/dashboard/stock");
    expect(screen.queryByTestId("attention-returnsOpen")).toBeNull();
    expect(screen.queryByTestId("attention-clear")).toBeNull();
  });

  it("nothing waiting: an explicit all-clear", async () => {
    vi.mocked(statsApi.getDashboardAttention).mockResolvedValue({
      total: 0,
      items: [{ key: "lowStock", count: 0, url: "/dashboard/stock" }],
    });
    show();
    await waitFor(() => screen.getByTestId("attention-clear"));
  });

  it("a failed request is an error with retry, never 'all clear'", async () => {
    vi.mocked(statsApi.getDashboardAttention)
      .mockRejectedValueOnce(new Error("x"))
      .mockResolvedValue({ total: 0, items: [] });
    show();
    await waitFor(() => screen.getByTestId("attention-error"));
    expect(screen.queryByTestId("attention-clear")).toBeNull();
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => screen.getByTestId("attention-clear"));
  });

  it("never renders a link that leaves the app", async () => {
    vi.mocked(statsApi.getDashboardAttention).mockResolvedValue({
      total: 1,
      items: [{ key: "lowStock", count: 1, url: "//evil.example/x" }],
    });
    show();
    await waitFor(() => screen.getByTestId("attention-block"));
    expect(screen.queryByTestId("attention-lowStock")).toBeNull();
  });
});
