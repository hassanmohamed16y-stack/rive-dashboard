/**
 * REL-03: the card switch in the dashboard is only the business half. The screen must say what
 * customers really get (the server's cardPaymentAvailable / cardPaymentGateOpen), and must never
 * suggest that turning the switch on activates card payment while the server gate is closed.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PaymentMethodsSettings, cardPaymentStatus } from "./PaymentMethodsSettings";
import type { StoreSettings } from "../api/settingsApi";
import apiClient from "../api/apiClient";
import { updateStoreSettings } from "../api/settingsApi";
import ar from "../i18n/locales/ar.json";
import en from "../i18n/locales/en.json";

vi.mock("../api/apiClient", () => ({ default: { get: vi.fn(), patch: vi.fn() } }));

const base = { storeName: "RIVÉ" } as StoreSettings;
const show = (s: Partial<StoreSettings>, onChange = vi.fn()) => {
  render(<PaymentMethodsSettings settings={{ ...base, ...s }} onChange={onChange} />);
  return { status: screen.getByTestId("card-payment-status"), onChange };
};

describe("cardPaymentStatus", () => {
  it.each([
    [{ cardPaymentEnabled: true, cardPaymentAvailable: true, cardPaymentGateOpen: true }, "available"],
    [{ cardPaymentEnabled: true, cardPaymentAvailable: false, cardPaymentGateOpen: false }, "gateClosed"],
    [{ cardPaymentEnabled: false, cardPaymentAvailable: false, cardPaymentGateOpen: false }, "gateClosed"],
    [{ cardPaymentEnabled: false, cardPaymentAvailable: false, cardPaymentGateOpen: true }, "switchOff"],
    // just switched on, not saved yet: the server has not confirmed anything
    [{ cardPaymentEnabled: true, cardPaymentAvailable: false, cardPaymentGateOpen: true }, "unknown"],
    // an older backend, or a malformed answer: never "available"
    [{ cardPaymentEnabled: true }, "unknown"],
    [{ cardPaymentEnabled: true, cardPaymentAvailable: true }, "unknown"],
    [{ cardPaymentEnabled: true, cardPaymentAvailable: "true" as never, cardPaymentGateOpen: true }, "unknown"],
    [{ cardPaymentEnabled: true, cardPaymentAvailable: true, cardPaymentGateOpen: "true" as never }, "unknown"],
  ])("%j -> %s", (s, expected) => {
    expect(cardPaymentStatus({ ...base, ...s } as StoreSettings)).toBe(expected);
  });
});

describe("PaymentMethodsSettings: card payment status", () => {
  beforeEach(() => vi.mocked(apiClient.patch).mockReset());

  it("switch ON while the server gate is closed: says clearly that card payment is NOT available", () => {
    const { status } = show({ cardPaymentEnabled: true, cardPaymentAvailable: false, cardPaymentGateOpen: false });
    expect(status.dataset.status).toBe("gateClosed");
    expect(status.getAttribute("role")).toBe("status");
    expect(status.textContent).toMatch(/غير متاح|NOT available/);
    expect(status.textContent).toMatch(/السيرفر|server/);
    expect(status.textContent).not.toMatch(/^الدفع بالبطاقة متاح|is available to customers/);
    // the switch itself still shows the saved business setting
    expect((screen.getByRole("checkbox", { name: /البطاقة|Card payment/ }) as HTMLInputElement).checked).toBe(true);
  });

  it("available only when the server says so", () => {
    const { status } = show({ cardPaymentEnabled: true, cardPaymentAvailable: true, cardPaymentGateOpen: true });
    expect(status.dataset.status).toBe("available");
  });

  it('an answer without the server fields is "not confirmed", never available', () => {
    const { status } = show({ cardPaymentEnabled: true });
    expect(status.dataset.status).toBe("unknown");
    expect(status.textContent).not.toMatch(/متاح للزباين\.|is available to customers/);
  });

  it("the status is tied to the switch for screen readers, and toggling only changes the business setting", () => {
    const { onChange } = show({ cardPaymentEnabled: false, cardPaymentAvailable: false, cardPaymentGateOpen: false });
    const box = screen.getByRole("checkbox", { name: /البطاقة|Card payment/ });
    expect(box.getAttribute("aria-describedby")).toBe("card-payment-status");
    fireEvent.click(box);
    expect(onChange).toHaveBeenCalledTimes(1);
    const next = onChange.mock.calls[0][0] as StoreSettings;
    expect(next.cardPaymentEnabled).toBe(true);
    expect(next.cardPaymentAvailable).toBe(false); // not changed by the dashboard
    expect(next.cardPaymentGateOpen).toBe(false);
  });

  it("the hint and every status text exist in both languages and never mention a variable name or secret", () => {
    for (const locale of [ar, en] as Array<Record<string, unknown>>) {
      const t = (locale.transferPayments ?? {}) as Record<string, unknown>;
      const statuses = t.cardStatus as Record<string, { title: string; body: string }>;
      expect(Object.keys(statuses).sort()).toEqual(["available", "gateClosed", "switchOff", "unknown"]);
      const all = [t.cardHint as string, ...Object.values(statuses).flatMap((s) => [s.title, s.body])];
      for (const text of all) {
        expect(text.length).toBeGreaterThan(10);
        expect(text).not.toMatch(/PAYMOB|HMAC|API[_ ]?KEY|secret|_ENABLED/i);
      }
    }
  });

  it("saving never sends the read-only server fields back", async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { storeName: "RIVÉ" } });
    await updateStoreSettings({
      storeName: "RIVÉ",
      cardPaymentEnabled: true,
      cardPaymentAvailable: true,
      cardPaymentGateOpen: true,
    });
    const body = vi.mocked(apiClient.patch).mock.calls[0][1] as Record<string, unknown>;
    expect(body.cardPaymentEnabled).toBe(true);
    expect(body).not.toHaveProperty("cardPaymentAvailable");
    expect(body).not.toHaveProperty("cardPaymentGateOpen");
  });
});
