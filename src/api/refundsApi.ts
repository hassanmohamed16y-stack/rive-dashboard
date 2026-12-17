import axios from "axios";
import apiClient from "./apiClient";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr } from "../i18n/tr";

/**
 * Refund monitoring and resolution (Phase 4B), matching the backend:
 *  GET  /api/v1/admin/refunds            (refunds.view)  -> { data: AdminRefund[], meta }
 *  GET  /api/v1/admin/refunds/summary    (refunds.view)  -> { counts, needsReview }
 *  POST /api/v1/admin/orders/:id/refunds/:refundId/resolve (refunds.resolve)
 */
export const REFUND_STATES = ["UNKNOWN", "PENDING", "PROCESSING", "CONFIRMED", "FAILED"] as const;
export type RefundState = (typeof REFUND_STATES)[number];

/** Why a refund needs a person; null when it does not. */
export type RefundReviewReason = "UNKNOWN_OUTCOME" | "STALE_PENDING" | "STALE_PROCESSING" | null;

export interface RefundHistoryEntry {
  action: string;
  at: string;
  actor: { id: string; fullName: string } | null;
  manual: boolean;
  outcome?: string;
  note?: string;
  paymobReference?: string;
  reason?: string;
  httpStatus?: number;
  error?: string;
}

export interface AdminRefund {
  id: string;
  orderId: string;
  orderNumber: string;
  status: RefundState;
  amountCents: number;
  amount: string;
  currency: string;
  paymobTransactionId: string;
  paymobRefundId: string | null;
  failureReason: string | null;
  requiresManualReview: boolean;
  reviewReason: RefundReviewReason;
  legacy: boolean;
  requestedBy: { id: string; fullName: string } | null;
  createdAt: string;
  updatedAt: string;
  processingAt: string | null;
  completedAt: string | null;
  history: RefundHistoryEntry[];
}

export interface RefundListResult {
  data: AdminRefund[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface RefundSummary {
  counts: Record<RefundState, number>;
  needsReview: number;
}

export interface ListRefundsParams {
  status?: RefundState[];
  needsReview?: boolean;
  orderId?: string;
  page?: number;
  limit?: number;
}

/**
 * Refund attempts that are still OPEN: not settled yet, so a person may have to act and the screen
 * must not start another refund. CONFIRMED is deliberately not here: it is settled and needs nobody.
 *
 * This is not the backend's "active" set. The backend counts PENDING / PROCESSING / CONFIRMED /
 * UNKNOWN as active to allow at most one such refund per order (a database constraint), so a
 * second refund of an already refunded order is refused by the server whatever this screen does.
 * Same states, two questions: "does it need attention?" (here) and "does it block another
 * refund?" (server). FAILED is in neither set: a failed attempt can be retried.
 */
export const ACTIVE_REFUND_STATES: ReadonlyArray<RefundState> = ["UNKNOWN", "PENDING", "PROCESSING"];

/** How the screen presents a refund: never shows UNKNOWN (or a stuck attempt) as done. */
export type RefundDisplayState = "automatic" | "investigate" | "confirmed" | "failed" | "unverified";

export const refundDisplayState = (r: Pick<AdminRefund, "status" | "requiresManualReview">): RefundDisplayState => {
  switch (r.status) {
    case "CONFIRMED":
      return "confirmed";
    case "FAILED":
      return "failed";
    case "UNKNOWN":
      return "unverified";
    default:
      // PENDING / PROCESSING: being handled automatically, unless stuck past the recovery window
      return r.requiresManualReview ? "investigate" : "automatic";
  }
};

const isState = (v: unknown): v is RefundState =>
  typeof v === "string" && (REFUND_STATES as readonly string[]).includes(v);

const isRefund = (v: unknown): v is AdminRefund => {
  if (typeof v !== "object" || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.id === "string" &&
    typeof r.orderId === "string" &&
    typeof r.orderNumber === "string" &&
    isState(r.status) &&
    typeof r.amountCents === "number" &&
    Array.isArray(r.history)
  );
};

export class RefundsRequestError extends Error {
  readonly httpStatus?: number;
  readonly code?: string;

  constructor(message: string, httpStatus?: number, code?: string) {
    super(message);
    this.name = "RefundsRequestError";
    this.httpStatus = httpStatus;
    this.code = code;
  }
}

const toRequestError = (err: unknown, fallback: string): RefundsRequestError => {
  const status = axios.isAxiosError(err) ? err.response?.status : undefined;
  const data = axios.isAxiosError(err) ? (err.response?.data as { code?: unknown } | undefined) : undefined;
  return new RefundsRequestError(
    getApiErrorMessage(err, fallback),
    status,
    typeof data?.code === "string" ? data.code : undefined,
  );
};

export const listRefunds = async (params: ListRefundsParams = {}): Promise<RefundListResult> => {
  const query: Record<string, string | number> = {
    page: params.page ?? 1,
    limit: params.limit ?? 20,
  };
  if (params.status?.length) query.status = params.status.join(",");
  if (params.needsReview) query.needsReview = "true";
  if (params.orderId) query.orderId = params.orderId;
  try {
    const res = await apiClient.get("/api/v1/admin/refunds", { params: query });
    const body = res.data as { data?: unknown; meta?: RefundListResult["meta"] } | undefined;
    if (!body || !Array.isArray(body.data) || !body.meta) {
      throw new RefundsRequestError(tr("refunds.errors.unreadable"));
    }
    if (!body.data.every(isRefund)) throw new RefundsRequestError(tr("refunds.errors.unreadable"));
    return { data: body.data, meta: body.meta };
  } catch (err: unknown) {
    if (err instanceof RefundsRequestError) throw err;
    throw toRequestError(err, tr("refunds.errors.load"));
  }
};

/** null when the summary cannot be read (the badge is then not shown). */
export const getRefundSummary = async (): Promise<RefundSummary | null> => {
  try {
    const res = await apiClient.get("/api/v1/admin/refunds/summary");
    const body = res.data as Partial<RefundSummary> | undefined;
    if (!body || typeof body.needsReview !== "number" || !Number.isInteger(body.needsReview) || body.needsReview < 0) {
      return null;
    }
    if (!body.counts || !REFUND_STATES.every((s) => typeof body.counts?.[s] === "number")) return null;
    return { counts: body.counts as Record<RefundState, number>, needsReview: body.needsReview };
  } catch {
    return null;
  }
};

export interface ResolveRefundInput {
  outcome: "CONFIRMED" | "FAILED";
  note: string;
  /** Required for CONFIRMED, must be empty for FAILED */
  paymobReference?: string;
  confirmVerified: boolean;
}

export type ResolveRefundOutcome =
  | { kind: "resolved"; status: "CONFIRMED" | "FAILED"; replayed: boolean }
  /** Someone else (or this admin in another tab) already decided: reload. */
  | { kind: "conflict"; message: string; code?: string }
  /** The input was refused (missing note / reference / verification, or no permission). */
  | { kind: "rejected"; message: string; code?: string; httpStatus?: number }
  /** No clear answer (network / timeout / server error): check the refund before trying again. */
  | { kind: "ambiguous"; message: string };

/**
 * Every code the backend's resolveUnknownRefund (src/payment/paymob.service.ts) and its controller can send,
 * each with its own translation (refunds.resolve.errors.<CODE>). Any other code, or none, keeps the server's
 * own text / the generic message: unknown codes are never translated by guessing.
 */
export const RESOLVE_ERROR_CODES = [
  "REFUND_RESOLUTION_UNVERIFIED",
  "REFUND_RESOLUTION_NOTE_REQUIRED",
  "REFUND_RESOLUTION_REFERENCE_REQUIRED",
  "REFUND_RESOLUTION_REFERENCE_CONFLICT",
  "REFUND_NOT_FOUND",
  "REFUND_NOT_RESOLVABLE",
  "REFUND_REFERENCE_IN_USE",
] as const;
const KNOWN_RESOLVE_CODES = new Set<string>(RESOLVE_ERROR_CODES);
/** Same limits as the backend (RESOLUTION_NOTE_MIN / RESOLUTION_NOTE_MAX). */
const RESOLVE_NOTE_MIN = 5;
const RESOLVE_NOTE_MAX = 500;

const resolveErrorMessage = (err: unknown, code: string | undefined): string =>
  code && KNOWN_RESOLVE_CODES.has(code)
    ? tr(`refunds.resolve.errors.${code}`, { v0: RESOLVE_NOTE_MIN, v1: RESOLVE_NOTE_MAX })
    : getApiErrorMessage(err, tr("refunds.resolve.failedGeneric"));

/** Sends ONE resolution. Never retries; the backend replays an identical decision safely. */
export const resolveRefund = async (
  orderId: string,
  refundId: string,
  input: ResolveRefundInput,
): Promise<ResolveRefundOutcome> => {
  const body: Record<string, unknown> = {
    outcome: input.outcome,
    note: input.note.trim(),
    confirmVerified: input.confirmVerified,
  };
  if (input.outcome === "CONFIRMED") body.paymobReference = (input.paymobReference ?? "").trim();
  try {
    const res = await apiClient.post(
      `/api/v1/admin/orders/${encodeURIComponent(orderId)}/refunds/${encodeURIComponent(refundId)}/resolve`,
      body,
      { timeout: 30_000 },
    );
    const data = res.data as { status?: unknown; replayed?: unknown } | undefined;
    if (data?.status !== input.outcome) {
      return { kind: "ambiguous", message: tr("refunds.resolve.ambiguous") };
    }
    return { kind: "resolved", status: input.outcome, replayed: data.replayed === true };
  } catch (err: unknown) {
    if (!axios.isAxiosError(err) || !err.response) {
      return { kind: "ambiguous", message: tr("refunds.resolve.ambiguous") };
    }
    const status = err.response.status;
    const code = (err.response.data as { code?: unknown } | undefined)?.code;
    const message = resolveErrorMessage(err, typeof code === "string" ? code : undefined);
    if (status >= 500) return { kind: "ambiguous", message: tr("refunds.resolve.ambiguous") };
    if (status === 409) return { kind: "conflict", message, code: typeof code === "string" ? code : undefined };
    return { kind: "rejected", message, code: typeof code === "string" ? code : undefined, httpStatus: status };
  }
};

export default { listRefunds, getRefundSummary, resolveRefund };
