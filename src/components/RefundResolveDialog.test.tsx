/**
 * Phase 4B: the resolution dialog asks for authoritative evidence and sends one request per click.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import RefundResolveDialog from "./RefundResolveDialog";
import * as refundsApi from "../api/refundsApi";
import { sampleRefund } from "../test/refundFixtures";

vi.mock("../api/refundsApi", async () => {
  const actual = await vi.importActual<typeof import("../api/refundsApi")>("../api/refundsApi");
  return { ...actual, resolveRefund: vi.fn() };
});

const submitButton = () => screen.getByRole("button", { name: "حفظ القرار" });
const pickConfirmed = () => fireEvent.click(screen.getByRole("radio", { name: /المبلغ أُعيد للعميل/ }));
const pickFailed = () => fireEvent.click(screen.getByRole("radio", { name: /المبلغ لم يُعد/ }));
const typeNote = (v: string) =>
  fireEvent.change(screen.getByLabelText("ملاحظة (ما الذي راجعته)"), { target: { value: v } });
const typeReference = (v: string) =>
  fireEvent.change(screen.getByLabelText("رقم عملية الاسترداد في Paymob"), { target: { value: v } });
const tickVerified = () =>
  fireEvent.click(screen.getByRole("checkbox", { name: "راجعت هذا الاسترداد في لوحة Paymob." }));

function renderDialog(onFinished = vi.fn(), onClose = vi.fn()) {
  render(<RefundResolveDialog refund={sampleRefund()} onClose={onClose} onFinished={onFinished} />);
  return { onFinished, onClose };
}

describe("RefundResolveDialog (Phase 4B)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the order, the amount and the Paymob payment, and tells the admin to check Paymob first", () => {
    renderDialog();
    expect(screen.getByTestId("resolve-order")).toHaveTextContent("RIV-1001");
    expect(screen.getByTestId("resolve-amount")).toHaveTextContent("150.00 EGP");
    expect(screen.getByText("987654")).toBeInTheDocument();
    expect(screen.getByText(/افتح لوحة Paymob أولًا/)).toBeInTheDocument();
  });

  it("CONFIRMED needs the reference, the note and the verification before it can be sent", async () => {
    vi.mocked(refundsApi.resolveRefund).mockResolvedValue({ kind: "resolved", status: "CONFIRMED", replayed: false });
    renderDialog();
    expect(submitButton()).toBeDisabled(); // no outcome chosen
    pickConfirmed();
    typeNote("Seen in Paymob as refunded");
    tickVerified();
    expect(submitButton()).toBeDisabled(); // reference missing
    typeReference("bad ref!");
    expect(submitButton()).toBeDisabled();
    expect(screen.getByText(/استخدم حروفًا وأرقامًا/)).toBeInTheDocument();
    typeReference("PMB-123");
    expect(submitButton()).toBeEnabled();
    fireEvent.click(submitButton());
    await waitFor(() => expect(refundsApi.resolveRefund).toHaveBeenCalledTimes(1));
    expect(refundsApi.resolveRefund).toHaveBeenCalledWith("cm0order1", "rf-1", {
      outcome: "CONFIRMED",
      note: "Seen in Paymob as refunded",
      paymobReference: "PMB-123",
      confirmVerified: true,
    });
  });

  it("FAILED needs the note and the verification, has no reference field, and explains what happens next", async () => {
    vi.mocked(refundsApi.resolveRefund).mockResolvedValue({ kind: "resolved", status: "FAILED", replayed: false });
    renderDialog();
    pickFailed();
    expect(screen.queryByLabelText("رقم عملية الاسترداد في Paymob")).not.toBeInTheDocument();
    expect(screen.getByText(/لن يُرسل أي شيء الآن/)).toBeInTheDocument();
    typeNote("abc"); // too short
    tickVerified();
    expect(submitButton()).toBeDisabled();
    typeNote("Not in the Paymob refunds list");
    fireEvent.click(submitButton());
    await waitFor(() => expect(refundsApi.resolveRefund).toHaveBeenCalledTimes(1));
    expect(vi.mocked(refundsApi.resolveRefund).mock.calls[0][2]).toMatchObject({
      outcome: "FAILED",
      paymobReference: undefined,
    });
  });

  it("without the verification tick nothing can be sent", () => {
    renderDialog();
    pickFailed();
    typeNote("Not in the Paymob refunds list");
    expect(submitButton()).toBeDisabled();
  });

  it("double clicks send one request; after success there is no second submit", async () => {
    let finish: (v: refundsApi.ResolveRefundOutcome) => void = () => undefined;
    vi.mocked(refundsApi.resolveRefund).mockImplementationOnce(() => new Promise((r) => (finish = r)));
    const { onFinished } = renderDialog();
    pickFailed();
    typeNote("Not in the Paymob refunds list");
    tickVerified();
    const button = submitButton();
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(button);
    expect(refundsApi.resolveRefund).toHaveBeenCalledTimes(1);
    await act(async () => finish({ kind: "resolved", status: "FAILED", replayed: false }));
    expect(screen.getByTestId("resolve-result")).toHaveAttribute("data-kind", "resolved");
    expect(screen.queryByRole("button", { name: "حفظ القرار" })).not.toBeInTheDocument();
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it("an ambiguous answer is shown and nothing is retried automatically", async () => {
    vi.mocked(refundsApi.resolveRefund).mockResolvedValueOnce({ kind: "ambiguous", message: "No clear answer" });
    const { onFinished } = renderDialog();
    pickFailed();
    typeNote("Not in the Paymob refunds list");
    tickVerified();
    fireEvent.click(submitButton());
    await screen.findByTestId("resolve-result");
    expect(screen.getByTestId("resolve-result")).toHaveAttribute("data-kind", "ambiguous");
    await new Promise((r) => setTimeout(r, 50));
    expect(refundsApi.resolveRefund).toHaveBeenCalledTimes(1);
    expect(onFinished).toHaveBeenCalledWith({ kind: "ambiguous", message: "No clear answer" });
  });

  it("a conflict (decided by someone else) is shown as such", async () => {
    vi.mocked(refundsApi.resolveRefund).mockResolvedValueOnce({
      kind: "conflict",
      message: "resolved meanwhile",
      code: "REFUND_NOT_RESOLVABLE",
    });
    renderDialog();
    pickFailed();
    typeNote("Not in the Paymob refunds list");
    tickVerified();
    fireEvent.click(submitButton());
    expect(await screen.findByTestId("resolve-result")).toHaveTextContent("تم حسم هذا الاسترداد");
  });
});
