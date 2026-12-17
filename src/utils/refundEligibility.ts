import type { Order } from "../api/ordersApi";
import { tr } from "../i18n/tr";

/**
 * Phase 4C: why the Refund action cannot be used for this card order, from the backend's answer.
 * Shipped / delivered card orders need an approved return; without an answer from the backend
 * (older server, or no refund permission) such an order is treated as not refundable yet.
 */
export const refundUnavailableReason = (order: Order): string | null => {
  const eligibility = order.refundEligibility;
  if (eligibility && !eligibility.allowed) return tr(`refundEligibility.${eligibility.code ?? "REFUND_NOT_ALLOWED"}`);
  if (eligibility === undefined && ["SHIPPED", "DELIVERED"].includes(String(order.status).toUpperCase())) {
    return tr("refundEligibility.REFUND_REQUIRES_APPROVED_RETURN");
  }
  return null;
};
