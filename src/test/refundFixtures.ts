import type { AdminRefund } from "../api/refundsApi";

/** A refund as GET /api/v1/admin/refunds returns it (Phase 4B). */
export const sampleRefund = (over: Partial<AdminRefund> = {}): AdminRefund => ({
  id: "rf-1",
  orderId: "cm0order1",
  orderNumber: "RIV-1001",
  status: "UNKNOWN",
  amountCents: 15000,
  amount: "150.00",
  currency: "EGP",
  paymobTransactionId: "987654",
  paymobRefundId: null,
  failureReason: "socket hang up",
  requiresManualReview: true,
  reviewReason: "UNKNOWN_OUTCOME",
  legacy: false,
  requestedBy: { id: "u1", fullName: "Owner" },
  createdAt: "2026-11-07T10:00:00.000Z",
  updatedAt: "2026-11-07T10:01:00.000Z",
  processingAt: "2026-11-07T10:00:01.000Z",
  completedAt: null,
  history: [{ action: "payment.refund_claimed", at: "2026-11-07T10:00:00.000Z", actor: null, manual: false }],
  ...over,
});
