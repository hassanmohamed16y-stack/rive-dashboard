import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import React from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import NotificationBell from "./NotificationBell";
import * as pushApi from "../api/pushApi";

const inbox = vi.hoisted(() => ({ unread: 2, clearUnread: vi.fn(), refreshInbox: vi.fn() }));
vi.mock("../context/InboxContext", () => ({ useInbox: () => inbox }));
vi.mock("../api/pushApi", async () => {
  const actual = await vi.importActual<typeof import("../api/pushApi")>("../api/pushApi");
  return { ...actual, getInbox: vi.fn(), markInboxRead: vi.fn(), markNotificationRead: vi.fn() };
});
const Where = () => <div data-testid="where">{useLocation().pathname}</div>;
const show = () =>
  render(
    <MemoryRouter initialEntries={["/dashboard/stats"]}>
      <NotificationBell />
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
const item = (over = {}) => ({
  id: "n1",
  kind: "order.created",
  level: "info" as const,
  title: "🛍️ طلب جديد",
  body: "RIV-1 | 1,500 ج.م",
  url: "/dashboard/orders/o1",
  createdAt: "2026-12-16T10:00:00Z",
  unread: true,
  ...over,
});

describe("D2 NotificationBell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    inbox.unread = 2;
    vi.mocked(pushApi.getInbox).mockResolvedValue({
      items: [item(), item({ id: "n2", url: "https://evil.example", unread: false })],
      unread: 2,
      lastReadAt: null,
    });
    vi.mocked(pushApi.markInboxRead).mockResolvedValue();
    vi.mocked(pushApi.markNotificationRead).mockResolvedValue();
  });

  it("R2: marks ONE item as read, only unread items have the button, the count is refreshed", async () => {
    show();
    fireEvent.click(screen.getByTestId("bell-button"));
    await waitFor(() => expect(screen.getAllByTestId("bell-item")).toHaveLength(2));
    expect(screen.getAllByTestId("bell-mark-one")).toHaveLength(1);
    fireEvent.click(screen.getByTestId("bell-mark-one"));
    await waitFor(() => expect(pushApi.markNotificationRead).toHaveBeenCalledWith("n1"));
    await waitFor(() => expect(screen.queryByTestId("bell-mark-one")).toBeNull());
    expect(pushApi.markInboxRead).not.toHaveBeenCalled();
    expect(inbox.refreshInbox).toHaveBeenCalled();
  });

  it("R2: a failed single mark shows the error state and keeps the item unread", async () => {
    vi.mocked(pushApi.markNotificationRead).mockRejectedValue(new Error("x"));
    show();
    fireEvent.click(screen.getByTestId("bell-button"));
    await waitFor(() => screen.getByTestId("bell-mark-one"));
    fireEvent.click(screen.getByTestId("bell-mark-one"));
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(screen.getByTestId("bell-mark-one")).toBeInTheDocument();
  });

  it("shows the unread count with an accessible name", () => {
    show();
    expect(screen.getByTestId("bell-count")).toHaveTextContent("2");
    expect(screen.getByTestId("bell-button").getAttribute("aria-label")).toMatch(/2/);
  });

  it("opens a panel with the latest items; an item opens its page; an external url is plain text", async () => {
    show();
    fireEvent.click(screen.getByTestId("bell-button"));
    await waitFor(() => expect(screen.getAllByTestId("bell-item")).toHaveLength(2));
    expect(pushApi.getInbox).toHaveBeenCalledWith({ limit: 6 });
    const items = screen.getAllByTestId("bell-item");
    expect(items[1].querySelector("a")).toBeNull();
    fireEvent.click(items[0].querySelector("a")!);
    expect(screen.getByTestId("where")).toHaveTextContent("/dashboard/orders/o1");
    await waitFor(() => expect(screen.queryByTestId("bell-panel")).toBeNull()); // closes on navigation
  });

  it("mark all as read clears the count", async () => {
    show();
    fireEvent.click(screen.getByTestId("bell-button"));
    await waitFor(() => screen.getAllByTestId("bell-item"));
    fireEvent.click(screen.getByTestId("bell-mark-all"));
    await waitFor(() => expect(pushApi.markInboxRead).toHaveBeenCalledTimes(1));
    expect(inbox.clearUnread).toHaveBeenCalled();
  });

  it("Escape closes it, and a failed load is an error, not an empty list", async () => {
    vi.mocked(pushApi.getInbox).mockRejectedValue(new Error("x"));
    show();
    fireEvent.click(screen.getByTestId("bell-button"));
    await waitFor(() => screen.getByRole("alert"));
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByTestId("bell-panel")).toBeNull());
  });
});
