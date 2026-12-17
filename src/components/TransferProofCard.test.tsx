import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "../i18n/i18n";
import { ToastProvider } from "./Toast";
import TransferProofCard from "./TransferProofCard";
import { transferSettingsProblem } from "./PaymentMethodsSettings";
import * as ordersApi from "../api/ordersApi";
import type { Order } from "../api/ordersApi";

const order = (over: Partial<Order> = {}): Order =>
  ({
    id: "ord_1",
    orderNumber: "RIV-1",
    status: "pending",
    paymentStatus: "pending",
    paymentMethod: "VODAFONE_CASH",
    paymentProofUrl: "https://res.cloudinary.com/x/proof.jpg",
    paymentProofAt: "2026-11-05T12:00:00.000Z",
    items: [],
    ...over,
  }) as Order;

const renderCard = (o: Order, onUpdated = vi.fn(), canConfirm = true) =>
  render(
    <ToastProvider>
      <TransferProofCard order={o} onUpdated={onUpdated} canConfirm={canConfirm} />
    </ToastProvider>,
  );

describe("TransferProofCard", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("shows the screenshot and confirms the money in one press", async () => {
    const paid = order({ status: "paid", paymentStatus: "paid" });
    const spy = vi.spyOn(ordersApi, "confirmTransferPayment").mockResolvedValue(paid);
    const onUpdated = vi.fn();
    renderCard(order(), onUpdated);

    expect(screen.getByRole("img", { name: "صورة التحويل" })).toHaveAttribute(
      "src",
      "https://res.cloudinary.com/x/proof.jpg",
    );
    fireEvent.click(screen.getByRole("button", { name: /تأكيد استلام الفلوس/ }));

    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(paid));
    expect(spy).toHaveBeenCalledWith("ord_1");
  });

  it("E1: without orders.confirm_payment the proof is shown but there is no confirm button", () => {
    renderCard(order(), vi.fn(), false);
    expect(screen.getByRole("img", { name: "صورة التحويل" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /تأكيد استلام الفلوس/ })).toBeNull();
  });

  it("says when no screenshot has arrived yet", () => {
    renderCard(order({ paymentProofUrl: null, reservationExpiresAt: "2026-11-06T12:00:00.000Z" }));
    expect(screen.getByText(/لسه مبعتتش صورة التحويل/)).toBeInTheDocument();
  });

  it('shows "money confirmed" for a paid order and no button', () => {
    renderCard(order({ status: "paid", paymentStatus: "paid" }));
    expect(screen.getByText(/الفلوس اتأكدت/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /تأكيد استلام الفلوس/ })).toBeNull();
  });

  it("shows nothing for cash-on-delivery orders", () => {
    const { container } = renderCard(order({ paymentMethod: "COD" }));
    expect(container.querySelector('[data-testid="transfer-proof-card"]')).toBeNull();
  });

  it("keeps the button on error and says why", async () => {
    vi.spyOn(ordersApi, "confirmTransferPayment").mockRejectedValue(new Error("الطلب اتلغى"));
    renderCard(order());
    fireEvent.click(screen.getByRole("button", { name: /تأكيد استلام الفلوس/ }));
    expect(await screen.findByText("الطلب اتلغى")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /تأكيد استلام الفلوس/ })).toBeEnabled();
  });
});

describe("payment settings checks", () => {
  it("needs the address / number before switching a transfer on", () => {
    expect(transferSettingsProblem({ storeName: "R", instapayEnabled: true, instapayAddress: " " })).toMatch(
      /إنستا باي/,
    );
    expect(transferSettingsProblem({ storeName: "R", vodafoneCashEnabled: true })).toMatch(/فودافون كاش/);
    expect(transferSettingsProblem({ storeName: "R", vodafoneCashNumber: "12345" })).toMatch(/01012345678/);
    expect(
      transferSettingsProblem({
        storeName: "R",
        instapayEnabled: true,
        instapayAddress: "rive@instapay",
        vodafoneCashEnabled: true,
        vodafoneCashNumber: "01012345678",
      }),
    ).toBeNull();
  });
});

describe("P3-6-S4-13 TransferProofCard scheme check", () => {
  it("renders no link or image for a javascript: proof URL", () => {
    renderCard(order({ paymentProofUrl: "javascript:alert(1)" }));
    expect(document.querySelector('a[href^="javascript"]')).toBeNull();
    expect(document.querySelector('img[src^="javascript"]')).toBeNull();
  });
});
