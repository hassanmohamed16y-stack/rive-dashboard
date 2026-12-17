import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { InboxPage } from "./InboxPage";
import * as pushApi from "../api/pushApi";

vi.mock("../api/pushApi");

describe("InboxPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(pushApi.markInboxRead).mockResolvedValue();
  });

  it("lists notifications with links and marks them read", async () => {
    vi.mocked(pushApi.getInbox).mockResolvedValue({
      unread: 1,
      lastReadAt: null,
      items: [
        {
          id: "n1",
          kind: "order.created",
          level: "info",
          title: "🛍️ طلب جديد",
          body: "RIV-1 | 1,500 ج.م",
          url: "/dashboard/orders/o1",
          createdAt: "2026-11-05T10:00:00Z",
          unread: true,
        },
        {
          id: "n2",
          kind: "system.alert_critical",
          level: "critical",
          title: "🔴 الموقع واقع",
          body: "",
          url: null,
          createdAt: "2026-11-05T09:00:00Z",
          unread: false,
        },
      ],
    });
    render(
      <MemoryRouter>
        <InboxPage />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getAllByTestId("inbox-item")).toHaveLength(2));
    expect(screen.getByText("🛍️ طلب جديد").closest("a")).toHaveAttribute("href", "/dashboard/orders/o1");
    expect(screen.getByText("🔴 الموقع واقع").closest("a")).toBeNull();
    await waitFor(() => expect(pushApi.markInboxRead).toHaveBeenCalled());
  });

  it("does not crash when the server answers without a list (found by the click-everything robot)", async () => {
    vi.mocked(pushApi.getInbox).mockResolvedValue([] as never);
    render(
      <MemoryRouter>
        <InboxPage />
      </MemoryRouter>,
    );
    await waitFor(() => expect(pushApi.getInbox).toHaveBeenCalled());
    expect(screen.queryAllByTestId("inbox-item")).toHaveLength(0);
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });
});
