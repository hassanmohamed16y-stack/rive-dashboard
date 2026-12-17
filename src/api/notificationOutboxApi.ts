import axios from "axios";
import apiClient from "./apiClient";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr } from "../i18n/tr";

/**
 * Customer-notification outbox (backend /api/v1/admin/notification-outbox; contract: e2e/admin-semantics.contract.json).
 * Everything is read defensively: an unknown state is shown as it is, never as SENT, and a malformed row is dropped (and counted).
 */
export const OUTBOX_STATES = ["PENDING", "SENDING", "SENT", "FAILED", "UNKNOWN"] as const;
export type OutboxState = (typeof OUTBOX_STATES)[number];

export interface OutboxRow {
  id: string;
  orderId: string;
  orderNumber: string;
  type: string;
  channel: string;
  status: OutboxState;
  attempts: number;
  lastError: string | null;
  providerMessageId: string | null;
  sentAs: string | null;
  createdAt: string;
  /** last change of the row = the last attempt (or the last admin action) */
  updatedAt: string | null;
  sentAt: string | null;
  nextAttemptAt: string | null;
  resolvedNote: string | null;
}

export interface OutboxList {
  data: OutboxRow[];
  /** rows the server sent that could not be read (never silently dropped) */
  unreadable: number;
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface OutboxSummary {
  counts: Record<OutboxState, number>;
  /** FAILED + UNKNOWN: the rows a person has to look at */
  needsAttention: number;
}

export class OutboxRequestError extends Error {
  readonly httpStatus?: number;
  readonly code?: string;
  constructor(message: string, httpStatus?: number, code?: string) {
    super(message);
    this.name = "OutboxRequestError";
    this.httpStatus = httpStatus;
    this.code = code;
  }
}

const isState = (v: unknown): v is OutboxState =>
  typeof v === "string" && (OUTBOX_STATES as readonly string[]).includes(v);
const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

export const parseOutboxRow = (v: unknown): OutboxRow | null => {
  if (typeof v !== "object" || v === null) return null;
  const r = v as Record<string, unknown>;
  const order = (typeof r.order === "object" && r.order !== null ? r.order : {}) as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.orderId !== "string" || !isState(r.status) || typeof r.type !== "string")
    return null;
  return {
    id: r.id,
    orderId: r.orderId,
    orderNumber: str(order.orderNumber) ?? "",
    type: r.type,
    channel: str(r.channel) ?? "",
    status: r.status,
    attempts: typeof r.attempts === "number" && Number.isInteger(r.attempts) && r.attempts >= 0 ? r.attempts : 0,
    lastError: str(r.lastError),
    providerMessageId: str(r.providerMessageId),
    sentAs: str(r.sentAs),
    createdAt: str(r.createdAt) ?? "",
    updatedAt: str(r.updatedAt),
    sentAt: str(r.sentAt),
    nextAttemptAt: str(r.nextAttemptAt),
    resolvedNote: str(r.resolvedNote),
  };
};

const toError = (err: unknown, fallback: string): OutboxRequestError => {
  const status = axios.isAxiosError(err) ? err.response?.status : undefined;
  const data = axios.isAxiosError(err) ? (err.response?.data as { code?: unknown } | undefined) : undefined;
  const code = typeof data?.code === "string" ? data.code : undefined;
  const known: Record<string, string> = {
    OUTBOX_DUPLICATE_RISK: "outbox.errors.duplicateRisk",
    OUTBOX_NOT_REQUEUEABLE: "outbox.errors.notRequeueable",
    OUTBOX_NOT_RESOLVABLE: "outbox.errors.notResolvable",
    OUTBOX_EVIDENCE_REQUIRED: "outbox.errors.evidenceRequired",
  };
  return new OutboxRequestError(
    code && known[code] ? tr(known[code]) : getApiErrorMessage(err, fallback),
    status,
    code,
  );
};

export const listOutbox = async (params: {
  status?: OutboxState;
  orderNumber?: string;
  page?: number;
  limit?: number;
}): Promise<OutboxList> => {
  try {
    const query: Record<string, string | number> = {};
    if (params.status) query.status = params.status;
    if (params.orderNumber?.trim()) query.orderNumber = params.orderNumber.trim();
    if (params.page) query.page = params.page;
    if (params.limit) query.limit = params.limit;
    const res = await apiClient.get("/api/v1/admin/notification-outbox", { params: query });
    const body = res.data as { data?: unknown; meta?: Record<string, unknown> };
    if (!Array.isArray(body?.data) || typeof body.meta !== "object" || body.meta === null)
      throw new OutboxRequestError(tr("outbox.errors.load"));
    const rows = body.data.map(parseOutboxRow);
    const num = (k: string) => (typeof body.meta![k] === "number" ? (body.meta![k] as number) : 0);
    return {
      data: rows.filter((r): r is OutboxRow => r !== null),
      unreadable: rows.filter((r) => r === null).length,
      meta: { page: num("page") || 1, limit: num("limit"), total: num("total"), totalPages: num("totalPages") },
    };
  } catch (err) {
    if (err instanceof OutboxRequestError) throw err;
    throw toError(err, tr("outbox.errors.load"));
  }
};

export const getOutboxSummary = async (): Promise<OutboxSummary> => {
  try {
    const res = await apiClient.get("/api/v1/admin/notification-outbox/summary");
    const raw = (res.data as { counts?: Record<string, unknown> })?.counts;
    if (typeof raw !== "object" || raw === null) throw new OutboxRequestError(tr("outbox.errors.load"));
    const counts = {} as Record<OutboxState, number>;
    for (const s of OUTBOX_STATES) {
      const n = raw[s];
      if (typeof n !== "number" || !Number.isInteger(n) || n < 0)
        throw new OutboxRequestError(tr("outbox.errors.load"));
      counts[s] = n;
    }
    return { counts, needsAttention: counts.FAILED + counts.UNKNOWN }; // computed here from the validated counts
  } catch (err) {
    if (err instanceof OutboxRequestError) throw err;
    throw toError(err, tr("outbox.errors.load"));
  }
};

/** FAILED -> queued again. UNKNOWN -> queued again ONLY with acceptPossibleDuplicate (the customer may get it twice). */
export const requeueOutbox = async (
  id: string,
  input: { note: string; acceptPossibleDuplicate?: boolean },
): Promise<void> => {
  try {
    await apiClient.post(`/api/v1/admin/notification-outbox/${encodeURIComponent(id)}/requeue`, {
      note: input.note,
      ...(input.acceptPossibleDuplicate ? { acceptPossibleDuplicate: true } : {}),
    });
  } catch (err) {
    throw toError(err, tr("outbox.errors.action"));
  }
};

/** UNKNOWN -> SENT, with the WhatsApp message id as evidence. There is no way to mark anything "sent" without it. */
export const markOutboxDelivered = async (
  id: string,
  input: { note: string; providerMessageId: string },
): Promise<void> => {
  try {
    await apiClient.post(`/api/v1/admin/notification-outbox/${encodeURIComponent(id)}/mark-delivered`, input);
  } catch (err) {
    throw toError(err, tr("outbox.errors.action"));
  }
};
