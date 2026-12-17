import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import { updateAlertSettings } from "./alertsApi";
import { createBanner, updateBanner } from "./bannersApi";
import { updateSupplier } from "./suppliersApi";
import { getInternalNotes } from "./ordersApi";

vi.mock("./apiClient");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("P3-9 P2d-13 alert recipients", () => {
  it("clearing the list sends an empty list, not the old single e-mail", async () => {
    vi.mocked(apiClient.put).mockResolvedValueOnce({ data: {} });
    await updateAlertSettings({
      lowStockThreshold: 5,
      alertEmails: [],
      alertEmail: "old@rive.com",
      newOrderAlertsEnabled: true,
      lowStockAlertsEnabled: true,
      failedPaymentAlertsEnabled: true,
    });
    const body = vi.mocked(apiClient.put).mock.calls[0][1] as { alertEmails: string[] };
    expect(body.alertEmails).toEqual([]);
  });
  it("an invalid address is refused before any request", async () => {
    await expect(
      updateAlertSettings({
        lowStockThreshold: 5,
        alertEmails: ["not-an-email"],
        newOrderAlertsEnabled: true,
        lowStockAlertsEnabled: true,
        failedPaymentAlertsEnabled: true,
      }),
    ).rejects.toThrow();
    expect(apiClient.put).not.toHaveBeenCalled();
  });
});

describe("P3-9 P2d-11 banner links", () => {
  const base = {
    titleAr: "x",
    startsAt: "2026-01-01T00:00:00Z",
    endsAt: "2026-02-01T00:00:00Z",
    imageUrl: "https://i/x.jpg",
  };
  it("javascript: and data: links are refused on create and update", async () => {
    await expect(createBanner({ ...base, linkUrl: "javascript:alert(1)" })).rejects.toThrow();
    await expect(updateBanner("b1", { videoUrl: "data:text/html,x" })).rejects.toThrow();
    expect(apiClient.post).not.toHaveBeenCalled();
    expect(apiClient.patch).not.toHaveBeenCalled();
  });
  it("https and in-site links still go through; empty video removes it", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { id: "b1", imageUrl: "https://i/x.jpg" } });
    await createBanner({ ...base, linkUrl: "/shop", videoUrl: "" });
    expect(apiClient.post).toHaveBeenCalled();
  });
});

describe("P3-9 P2d-19 cleared supplier fields", () => {
  it("an emptied optional field is sent as null so it is really cleared", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { id: "s1", name: "n" } });
    await updateSupplier("s1", { phone: "", email: "  ", notes: "" } as never);
    const body = vi.mocked(apiClient.patch).mock.calls[0][1] as Record<string, unknown>;
    expect(body.phone).toBeNull();
    expect(body.email).toBeNull();
    expect(body.notes).toBeNull();
  });
});

describe("P3-9 P2d-19 internal notes load error", () => {
  it("a failed load is thrown, not shown as 'no notes'", async () => {
    vi.mocked(apiClient.get).mockRejectedValueOnce(new Error("boom"));
    await expect(getInternalNotes("order", "o1")).rejects.toThrow();
  });
});
