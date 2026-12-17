import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import React from "react";
import { ToastProvider } from "../Toast";
import AgentLinkPanel from "./AgentLinkPanel";
import * as api from "../../api/agentEventsApi";

vi.mock("../../api/agentEventsApi", () => ({
  getAgentLinkStats: vi.fn(),
  getAgentEvents: vi.fn(),
  resendAgentEvent: vi.fn(),
}));

const renderPanel = () =>
  render(
    <ToastProvider>
      <AgentLinkPanel />
    </ToastProvider>,
  );

describe("AgentLinkPanel", () => {
  beforeEach(() => {
    vi.mocked(api.getAgentLinkStats).mockResolvedValue({
      sending_enabled: false,
      test_mode: true,
      counts: { pending: 4, sending: 0, delivered: 10, failed: 1 },
    });
    vi.mocked(api.getAgentEvents).mockResolvedValue({
      data: [
        {
          id: "evt_1",
          type: "order.created",
          status: "failed",
          attempts: 7,
          lastError: "HTTP 503",
          createdAt: "2026-10-24T10:00:00Z",
        },
        {
          id: "evt_2",
          type: "payment.succeeded",
          status: "delivered",
          attempts: 1,
          createdAt: "2026-10-24T10:01:00Z",
        },
      ],
      total: 2,
      page: 1,
      limit: 20,
      totalPages: 1,
    });
    vi.mocked(api.resendAgentEvent).mockResolvedValue();
  });

  it("shows counts, the sending switch state and recent events", async () => {
    renderPanel();
    await waitFor(() => expect(screen.getByTestId("agent-count-pending").textContent).toBe("4"));
    expect(screen.getByTestId("agent-count-failed").textContent).toBe("1");
    expect(screen.getByTestId("agent-sending-badge")).toBeTruthy();
    expect(screen.getByText("order.created")).toBeTruthy();
    expect(screen.getByText("payment.succeeded")).toBeTruthy();
  });

  it("offers resend only for failed events and calls the API", async () => {
    renderPanel();
    await waitFor(() => screen.getByText("order.created"));
    const buttons = screen.getAllByRole("button").filter((b) => b.textContent?.trim().length);
    const resend = buttons.filter((b) => b.querySelector("svg") && b.closest("td"));
    expect(resend).toHaveLength(1);
    fireEvent.click(resend[0]);
    await waitFor(() => expect(api.resendAgentEvent).toHaveBeenCalledWith("evt_1"));
  });

  it("filters by status when a count card is clicked", async () => {
    renderPanel();
    await waitFor(() => screen.getByTestId("agent-count-failed"));
    fireEvent.click(screen.getByTestId("agent-count-failed").closest("button")!);
    await waitFor(() => expect(api.getAgentEvents).toHaveBeenLastCalledWith({ status: "failed", limit: 20 }));
  });
});
