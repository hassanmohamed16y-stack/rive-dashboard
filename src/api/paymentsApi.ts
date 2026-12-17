import apiClient from "./apiClient";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

/**
 * نتيجة POST /api/v1/payments/reconcile كما يرسلها الباك اند (PaymobService.reconcilePayments).
 * ADM-02: الواجهة تقرأ هذه الحقول فقط، ولا تعتبر أي حقل ناقص أو غير صالح "صفرًا" أو "نظيفًا".
 */
export interface ReconciliationMismatch {
  orderId: string;
  orderNumber: string;
  dbStatus: string;
  dbPaymentStatus: string;
  paymobStatus: string;
  paymobTransactionId?: string;
  details?: string;
}

/** استردادات لم يتأكد إرجاع مبلغها (PENDING / PROCESSING / UNKNOWN أو قيد سجل قديم) */
export interface UnconfirmedRefund {
  orderId: string;
  orderNumber: string;
  /** آخر قيد في سجل الاسترداد: payment.refund_claimed أو payment.refund_unconfirmed */
  lastEntry: string;
  at: string;
  refundId?: string;
  status?: string;
}

/** نتيجة استعادة الاستردادات المتوقفة (يشغلها السيرفر قبل التسوية) */
export interface RefundRecovery {
  /** استردادات لم تُرسل لـ Paymob أصلًا وأُغلقت كفاشلة */
  released: number;
  /** استردادات انقطعت أثناء الإرسال وأصبحت نتيجتها غير معروفة */
  markedUnknown: number;
  /** استردادات تعذر تحريكها في هذا التشغيل (تبقى كما هي وتُعاد محاولتها). غائب في سيرفر أقدم. */
  failed?: number;
  /** ما زالت هناك استردادات متوقفة بعد حدود هذا التشغيل. غائب في سيرفر أقدم. */
  hasMore?: boolean;
}

/** F-03: how far the Paymob scan got in this run. Absent when the server is older. */
export interface ReconciliationScan {
  scanned: number;
  /** true: candidates remain; the result is not complete and running it again continues where this stopped. */
  hasMore: boolean;
  /** true: this run continued from where the previous scan stopped. */
  resumed: boolean;
  /** Why the run stopped before the end of the scan; null/absent when it finished. */
  stoppedReason?: "page_limit" | "time_budget" | "rate_limited" | null;
}

export const RECONCILIATION_COUNT_FIELDS = [
  "checkedCount",
  "repairedCount",
  "manualReviewCount",
  "mismatchesCount",
  "unlinkedIntentions",
  "failedChecks",
] as const;
export type ReconciliationCountField = (typeof RECONCILIATION_COUNT_FIELDS)[number];

/** الرد الخام كما يصل من السيرفر */
export interface ReconciliationResult {
  checkedCount: number;
  repairedCount: number;
  manualReviewCount: number;
  mismatchesCount: number;
  unlinkedIntentions: number;
  failedChecks: number;
  mismatches: ReconciliationMismatch[];
  /** null: السيرفر لم يستطع تشغيل استعادة الاستردادات */
  refundRecovery: RefundRecovery | null;
  /** null: السيرفر لم يستطع قراءة الاستردادات غير المؤكدة (ليس "لا يوجد") */
  unconfirmedRefunds: UnconfirmedRefund[] | null;
}

/**
 * - clean:         اكتملت بدون أي فروقات.
 * - discrepancies: اكتملت ووُجدت فروقات (بعضها أُصلح تلقائيًا) لا تحتاج تدخلًا.
 * - manual_review: توجد طلبات أو استردادات تحتاج مراجعة يدوية.
 * - incomplete:    لم تكتمل الفحوص أو تعذرت قراءة جزء من النتيجة؛ لا يمكن اعتبارها سليمة.
 */
export type ReconciliationOutcome = "clean" | "discrepancies" | "manual_review" | "incomplete";

/** النتيجة بعد التحقق من كل حقل؛ الحقول غير المقروءة = null وتُذكر في unreadable */
export interface ReconciliationReport {
  counts: Record<ReconciliationCountField, number | null>;
  mismatches: ReconciliationMismatch[] | null;
  refundRecovery: RefundRecovery | null;
  unconfirmedRefunds: UnconfirmedRefund[] | null;
  /** أسماء الحقول التي لم تُقرأ أو كانت غير صالحة */
  unreadable: string[];
  outcome: ReconciliationOutcome;
  /** What the server says about each half (only when it sent it; older servers do not). */
  phases?: ReconciliationPhases;
  /** F-03: scan progress (only when the server sent it). */
  scan?: ReconciliationScan;
  /** F-03: orders whose stored Paymob transaction id was unusable (not fetched, need a person). Absent on an older server. */
  invalidRecords?: number;
  /** Lookups that could not be completed (timeout / 5xx / network / rate limit): NOT verified, so never a clean result. */
  deferredChecks?: number;
  /** Orders Paymob answered "not found" / refused the reference for: a case for a person (manual review). */
  providerRejected?: number;
  /** false: the server says the reconciliation is not complete (one half failed). Absent: not said. */
  complete?: boolean;
}

/** Paymob check state as the server reports it; anything else it might send is "unknown". */
export type PaymobPhaseState = "ok" | "failed" | "not_configured" | "unknown";
/** Refund recovery state as the server reports it. */
export type RecoveryPhaseState = "ok" | "failed" | "unknown";
export interface ReconciliationPhases {
  paymob: PaymobPhaseState;
  refundRecovery: RecoveryPhaseState;
}

/**
 * What a failed Paymob check (HTTP 502 / 503) can still tell: the refund recovery runs on its own before the
 * Paymob check, so it may have worked even though the request failed. Every field is read defensively.
 *  - recoveryState 'ok'          the server sent a readable recovery result (released / markedUnknown)
 *  - recoveryState 'failed'      the server says the recovery itself failed (nothing is known about stalled refunds)
 *  - recoveryState 'unavailable' the answer says nothing readable about the recovery (older server, odd body)
 * It never makes the request a success.
 */
export interface PartialReconciliation {
  httpStatus: number;
  phases: ReconciliationPhases | null;
  complete: boolean | null;
  refundRecovery: RefundRecovery | null;
  unconfirmedRefunds: UnconfirmedRefund[] | null;
  recoveryState: "ok" | "failed" | "unavailable";
  unreadable: string[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const readCount = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);

const readString = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);

const optionalString = (v: unknown): string | undefined => (typeof v === "string" && v ? v : undefined);

const parseMismatch = (v: unknown): ReconciliationMismatch | null => {
  if (!isRecord(v)) return null;
  const orderId = readString(v.orderId);
  const orderNumber = readString(v.orderNumber);
  if (!orderId && !orderNumber) return null;
  return {
    orderId: orderId ?? "",
    orderNumber: orderNumber ?? "",
    dbStatus: optionalString(v.dbStatus) ?? "",
    dbPaymentStatus: optionalString(v.dbPaymentStatus) ?? "",
    paymobStatus: optionalString(v.paymobStatus) ?? "",
    paymobTransactionId: optionalString(v.paymobTransactionId),
    details: optionalString(v.details),
  };
};

const parseUnconfirmedRefund = (v: unknown): UnconfirmedRefund | null => {
  if (!isRecord(v)) return null;
  const orderId = readString(v.orderId);
  const orderNumber = readString(v.orderNumber);
  if (!orderId && !orderNumber) return null;
  return {
    orderId: orderId ?? "",
    orderNumber: orderNumber ?? "",
    lastEntry: optionalString(v.lastEntry) ?? "",
    at: optionalString(v.at) ?? "",
    refundId: optionalString(v.refundId),
    status: optionalString(v.status),
  };
};

/** يقرأ قائمة؛ أي عنصر غير صالح يُسجل كغير مقروء (لا يُحذف بصمت). */
const parseList = <T>(
  raw: unknown,
  name: string,
  parseItem: (v: unknown) => T | null,
  unreadable: string[],
): T[] | null => {
  if (!Array.isArray(raw)) {
    unreadable.push(name);
    return null;
  }
  const items: T[] = [];
  raw.forEach((entry, index) => {
    const item = parseItem(entry);
    if (item) items.push(item);
    else unreadable.push(`${name}[${index}]`);
  });
  return items;
};

/** يحوّل رد السيرفر إلى تقرير موثوق، دون افتراض قيم للحقول الناقصة. */
export const parseReconciliationResult = (raw: unknown): ReconciliationReport => {
  const body = isRecord(raw) ? raw : {};
  const unreadable: string[] = [];
  if (!isRecord(raw)) unreadable.push("response");

  const counts = {} as Record<ReconciliationCountField, number | null>;
  for (const field of RECONCILIATION_COUNT_FIELDS) {
    const value = readCount(body[field]);
    counts[field] = value;
    if (value === null) unreadable.push(field);
  }

  const mismatches = parseList(body.mismatches, "mismatches", parseMismatch, unreadable);
  const unconfirmedRefunds = parseList(
    body.unconfirmedRefunds,
    "unconfirmedRefunds",
    parseUnconfirmedRefund,
    unreadable,
  );

  let refundRecovery: RefundRecovery | null = null;
  if (isRecord(body.refundRecovery)) {
    refundRecovery = readRecovery(body.refundRecovery);
  }
  if (!refundRecovery) unreadable.push("refundRecovery");

  const phases = readPhases(body.phases);
  const complete = typeof body.complete === "boolean" ? body.complete : undefined;
  const scan = readScan(body.scan);
  const invalidRecords = readCount(body.invalidRecords) ?? undefined;
  const deferredChecks = readCount(body.deferredChecks) ?? undefined;
  const providerRejected = readCount(body.providerRejected) ?? undefined;
  // The server says one half did not finish, or Paymob is not reported "ok", or candidates remain: never a clean result.
  const notComplete =
    complete === false ||
    (phases !== undefined && phases.paymob !== "ok") ||
    scan?.hasMore === true ||
    (invalidRecords ?? 0) > 0 ||
    (deferredChecks ?? 0) > 0 ||
    (refundRecovery?.failed ?? 0) > 0 ||
    refundRecovery?.hasMore === true;

  return {
    counts,
    mismatches,
    refundRecovery,
    unconfirmedRefunds,
    unreadable,
    outcome: classifyReconciliation(counts, mismatches, refundRecovery, unconfirmedRefunds, unreadable, notComplete),
    ...(phases ? { phases } : {}),
    ...(complete !== undefined ? { complete } : {}),
    ...(scan ? { scan } : {}),
    ...(invalidRecords !== undefined ? { invalidRecords } : {}),
    ...(deferredChecks !== undefined ? { deferredChecks } : {}),
    ...(providerRejected !== undefined ? { providerRejected } : {}),
  };
};

const readScan = (v: unknown): ReconciliationScan | undefined => {
  if (!isRecord(v) || typeof v.hasMore !== "boolean") return undefined;
  const scanned = readCount(v.scanned);
  const reason =
    v.stoppedReason === "page_limit" || v.stoppedReason === "time_budget" || v.stoppedReason === "rate_limited"
      ? v.stoppedReason
      : null;
  return { scanned: scanned ?? 0, hasMore: v.hasMore, resumed: v.resumed === true, stoppedReason: reason };
};

const readPhases = (v: unknown): ReconciliationPhases | undefined => {
  if (!isRecord(v)) return undefined;
  const paymob: PaymobPhaseState =
    v.paymob === "ok" || v.paymob === "failed" || v.paymob === "not_configured" ? v.paymob : "unknown";
  const refundRecovery: RecoveryPhaseState =
    v.refundRecovery === "ok" || v.refundRecovery === "failed" ? v.refundRecovery : "unknown";
  return { paymob, refundRecovery };
};

const readRecovery = (v: unknown): RefundRecovery | null => {
  if (!isRecord(v)) return null;
  const released = readCount(v.released);
  const markedUnknown = readCount(v.markedUnknown);
  if (released === null || markedUnknown === null) return null;
  const failed = readCount(v.failed);
  return {
    released,
    markedUnknown,
    ...(failed !== null ? { failed } : {}),
    ...(typeof v.hasMore === "boolean" ? { hasMore: v.hasMore } : {}),
  };
};

/**
 * The body of a 502 / 503 answer of POST /payments/reconcile. Returns null when it carries none of the new
 * fields (older server, empty body, HTML or invalid JSON): the caller then shows the plain error as before.
 */
export const parsePartialReconciliation = (raw: unknown, httpStatus: number): PartialReconciliation | null => {
  if (!isRecord(raw)) return null;
  const hasAny = ["phases", "complete", "refundRecovery", "unconfirmedRefunds"].some((k) => k in raw);
  if (!hasAny) return null;

  const unreadable: string[] = [];
  const phases = readPhases(raw.phases) ?? null;
  const complete = typeof raw.complete === "boolean" ? raw.complete : null;
  const refundRecovery = readRecovery(raw.refundRecovery);
  const unconfirmedRefunds =
    "unconfirmedRefunds" in raw && raw.unconfirmedRefunds !== null
      ? parseList(raw.unconfirmedRefunds, "unconfirmedRefunds", parseUnconfirmedRefund, unreadable)
      : null;

  // "ok" needs the server to say the recovery worked AND a readable result; a null result next to
  // phases.refundRecovery "failed" is a failed recovery, not "nothing stalled".
  let recoveryState: PartialReconciliation["recoveryState"] = "unavailable";
  if (refundRecovery && phases?.refundRecovery !== "failed") recoveryState = "ok";
  else if (phases?.refundRecovery === "failed") recoveryState = "failed";

  return {
    httpStatus,
    phases,
    complete,
    refundRecovery: recoveryState === "ok" ? refundRecovery : null,
    unconfirmedRefunds,
    recoveryState,
    unreadable,
  };
};

/**
 * Whether the refunds list may have changed because of this reconciliation, so the Refunds badge should reload.
 * The server runs the refund recovery first, so any answer that reached it can have moved refunds, except a
 * clean recovery that moved none. A request that never reached the server (no HTTP status) or was refused
 * (4xx) changed nothing.
 */
export const reconciliationMayHaveChangedRefunds = (outcome: {
  report?: ReconciliationReport | null;
  error?: ReconciliationRequestError | null;
}): boolean => {
  if (outcome.report) {
    const recovery = outcome.report.refundRecovery;
    return recovery === null || recovery.released > 0 || recovery.markedUnknown > 0;
  }
  const status = outcome.error?.httpStatus;
  if (typeof status !== "number" || status < 500) return false;
  const partial = outcome.error?.partial ?? null;
  if (partial?.recoveryState === "ok") {
    return (partial.refundRecovery?.released ?? 0) > 0 || (partial.refundRecovery?.markedUnknown ?? 0) > 0;
  }
  return true; // recovery failed or its result is unknown: it may still have changed something
};

const classifyReconciliation = (
  counts: Record<ReconciliationCountField, number | null>,
  mismatches: ReconciliationMismatch[] | null,
  refundRecovery: RefundRecovery | null,
  unconfirmedRefunds: UnconfirmedRefund[] | null,
  unreadable: string[],
  notComplete = false,
): ReconciliationOutcome => {
  // Anything unread, or checks that could not run, means the result cannot be called clean.
  if (unreadable.length > 0 || (counts.failedChecks ?? 0) > 0 || notComplete) return "incomplete";
  if (
    (counts.manualReviewCount ?? 0) > 0 ||
    (unconfirmedRefunds?.length ?? 0) > 0 ||
    (refundRecovery?.markedUnknown ?? 0) > 0
  ) {
    return "manual_review";
  }
  if (
    (counts.mismatchesCount ?? 0) > 0 ||
    (mismatches?.length ?? 0) > 0 ||
    (counts.unlinkedIntentions ?? 0) > 0 ||
    (counts.repairedCount ?? 0) > 0 ||
    (refundRecovery?.released ?? 0) > 0
  ) {
    return "discrepancies";
  }
  return "clean";
};

/** رابط آمن لصفحة الطلب، أو null إذا لم يكن المعرّف صالحًا */
export const orderDetailPath = (orderId: string | undefined | null): string | null =>
  typeof orderId === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(orderId)
    ? `/dashboard/orders/${encodeURIComponent(orderId)}`
    : null;

/** فشل طلب التسوية نفسه (لم تصل نتيجة كاملة) */
export class ReconciliationRequestError extends Error {
  readonly httpStatus?: number;
  /** What a 502 / 503 body still says about the refund recovery; null when it says nothing readable. */
  readonly partial: PartialReconciliation | null;

  constructor(message: string, httpStatus?: number, partial: PartialReconciliation | null = null) {
    super(message);
    this.name = "ReconciliationRequestError";
    this.httpStatus = httpStatus;
    this.partial = partial;
  }
}

/**
 * إجراء تسوية المدفوعات مع Paymob (POST /api/v1/payments/reconcile)
 * يعيد تقريرًا متحققًا منه، أو يرمي ReconciliationRequestError إذا فشل الطلب (502 / 503 مع تفاصيل الاستردادات إن وُجدت).
 */
export const reconcilePayments = async (): Promise<ReconciliationReport> => {
  try {
    const response = await apiClient.post("/api/v1/payments/reconcile");
    return parseReconciliationResult(response.data);
  } catch (err: unknown) {
    console.error("خطأ تسوية المدفوعات:", logSafe(err));
    const res = (err as { response?: { status?: unknown; data?: unknown } })?.response;
    const status = typeof res?.status === "number" ? res.status : undefined;
    // Only a 502 / 503 carries the partial details (the Paymob half failed, the refund recovery ran on its own).
    const partial = status === 502 || status === 503 ? parsePartialReconciliation(res?.data, status) : null;
    const code =
      isRecord(res?.data) && typeof (res?.data as Record<string, unknown>).code === "string"
        ? ((res?.data as Record<string, unknown>).code as string)
        : undefined;
    // F-09: another reconciliation is running; nothing was done. Said plainly, in Arabic, instead of the server's English text.
    const message =
      status === 409 && code === "RECONCILE_ALREADY_RUNNING"
        ? tr("reconciliation.alreadyRunning")
        : getApiErrorMessage(err, tr("auto.6d5bdba9"));
    throw new ReconciliationRequestError(message, status, partial);
  }
};

export default {
  reconcilePayments,
};
