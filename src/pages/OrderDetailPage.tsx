import React, { useEffect, useRef, useState } from "react";
import { copyText } from "../utils/clipboard";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  ArrowRight,
  Printer,
  MessageCircle,
  Undo2,
  Share2,
  Clock,
  User,
  Mail,
  Phone,
  MapPin,
  Package,
  Calendar,
  AlertTriangle,
  XCircle,
  Truck,
  Tag,
  Save,
  CreditCard,
  RefreshCw,
  ShieldAlert,
  Send,
  Copy,
  ExternalLink,
  Edit3,
  CheckCircle2,
  Trash2,
} from "lucide-react";
import {
  getOrderById,
  updateOrderStatus,
  updateOrderShippingInfo,
  getInternalNotes,
  createInternalNote,
  updateInternalNote,
  deleteInternalNote,
  markCodCollected,
  refundOrder,
  createRefundIdempotencyKey,
  isCardPayment,
  type RefundOutcome,
  deleteOrder,
  type Order,
  type OrderStatus,
  type InternalNote,
  ORDER_STATUS_LABELS,
  getSelectableOrderStatuses,
} from "../api/ordersApi";
import { getStoreSettings, type StoreSettings } from "../api/settingsApi";
import {
  getAlertSettings,
  isHighValueOrderNeedingReview,
  type AlertSettings,
  DEFAULT_ALERT_SETTINGS,
} from "../api/alertsApi";
import { SHIPPING_CARRIERS, getTrackingUrl } from "../config/shipping";
import { whatsAppLink } from "../utils/whatsapp";
import { shareText } from "../utils/shareOrder";
import OrderProfitCard from "../components/OrderProfitCard";
import TransferProofCard from "../components/TransferProofCard";
import { useToast } from "../components/Toast";
import LoadingSpinner from "../components/LoadingSpinner";
import ConfirmationModal from "../components/ConfirmationModal";
import CustomerBadge from "../components/CustomerBadge";
import StatusBadge from "../components/StatusBadge";
import SendMessageModal from "../components/SendMessageModal";
import { getCustomerByEmail, type CustomerSummary } from "../api/customersApi";
import { calculateCustomerCategory, type CustomerCategoryInfo } from "../utils/customerUtils";
import { formatUserDisplay } from "../utils/userUtils";
import { useRole } from "../context/RoleContext";
import { ACTIVE_REFUND_STATES, type AdminRefund, type ResolveRefundOutcome } from "../api/refundsApi";
import RefundAttemptCard from "../components/RefundAttemptCard";
import ReturnActions from "../components/ReturnActions";
import ReturnSummary from "../components/ReturnSummary";
import { refundUnavailableReason } from "../utils/refundEligibility";
import RefundResolveDialog from "../components/RefundResolveDialog";
import { REFUNDS_CHANGED_EVENT } from "../utils/refundEvents";
import { tr, locale } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

export const OrderDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();
  const { hasPermission } = useRole();
  const canUpdateCustomer = hasPermission("customers.edit");
  const canUpdateShipping = hasPermission("orders.update_status");
  const canConfirmPayment = hasPermission("orders.confirm_payment");
  const canDeleteOrder = hasPermission("orders.delete");
  const canResolveRefunds = hasPermission("refunds.resolve");
  /** The backend refuses a refund without orders.refund (403); the screen just does not offer it. Never the only protection. */
  const canRefund = hasPermission("orders.refund");
  /** UNKNOWN refund being resolved from this page (Phase 4B) */
  const [resolvingRefund, setResolvingRefund] = useState<AdminRefund | null>(null);
  const canOpenReturn = canUpdateShipping;
  const canSeeProfit = hasPermission("products.edit");
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeletingOrder, setIsDeletingOrder] = useState(false);

  const [order, setOrder] = useState<Order | null>(null);
  const [customerSummary, setCustomerSummary] = useState<CustomerSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedStatus, setSelectedStatus] = useState<OrderStatus>("pending");
  const [statusNote, setStatusNote] = useState("");
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const [carrier, setCarrier] = useState<string>("other");
  const [trackingNumber, setTrackingNumber] = useState<string>("");
  const [isUpdatingShipping, setIsUpdatingShipping] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);
  const [isRefunding, setIsRefunding] = useState(false);
  /** نتيجة آخر محاولة استرداد، تبقى ظاهرة حتى يتعامل معها الأدمن (ADM-01) */
  const [refundNotice, setRefundNotice] = useState<{
    tone: "success" | "warning" | "error";
    message: string;
  } | null>(null);
  /** يمنع إرسال طلب ثانٍ أثناء تنفيذ الأول (نقر مزدوج، أو التنقل لطلب آخر أثناء التنفيذ) */
  const refundInFlight = useRef(false);
  /**
   * مفاتيح Idempotency لكل طلب على حدة (ADM-03). الصفحة تبقى مركّبة عند الانتقال من طلب لآخر،
   * لذلك المفتاح مربوط بمعرّف الطلب: طلب جديد لا يرث مفتاح طلب سابق، والعودة لنفس الطلب بعد
   * نتيجة غير مؤكدة تعيد استخدام مفتاحه (فلا يُستدعى Paymob مرتين). يُحذف بعد نتيجة نهائية.
   */
  const refundKeys = useRef<Map<string, string>>(new Map());
  /** الطلب المعروض حاليًا؛ نتيجة استرداد لطلب آخر لا تغيّر هذه الصفحة */
  const currentOrderIdRef = useRef<string | undefined>(id);

  // ADM-03: تنبيه الاسترداد ونافذة التأكيد يخصان الطلب المعروض فقط.
  useEffect(() => {
    currentOrderIdRef.current = id;
    setRefundNotice(null);
    setIsRefundModalOpen(false);
    setResolvingRefund(null);
  }, [id]);
  const [isMarkingCodCollected, setIsMarkingCodCollected] = useState(false);

  const [customerCategory, setCustomerCategory] = useState<CustomerCategoryInfo | null>(null);
  const [isSendMessageModalOpen, setIsSendMessageModalOpen] = useState(false);
  const [alertSettings, setAlertSettings] = useState<AlertSettings>(DEFAULT_ALERT_SETTINGS);
  const [storeSettings, setStoreSettings] = useState<StoreSettings | null>(null);

  const [notesList, setNotesList] = useState<InternalNote[]>([]);
  const [notesLoadFailed, setNotesLoadFailed] = useState(false);
  const [newNoteText, setNewNoteText] = useState<string>("");
  const [isSavingInternalNotes, setIsSavingInternalNotes] = useState<boolean>(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState<string>("");
  const [isUpdatingNote, setIsUpdatingNote] = useState<boolean>(false);

  // Both settings need settings.view; the page works with the defaults without it (P4-NEW-7).
  const canViewSettings = hasPermission("settings.view");
  useEffect(() => {
    if (!canViewSettings) return;
    getAlertSettings().then((st) => setAlertSettings(st));
    getStoreSettings()
      .then((st) => setStoreSettings(st))
      .catch(() => null);
  }, [canViewSettings]);

  const loadInternalNotes = async (orderId: string) => {
    const list = await getInternalNotes("order", orderId);
    setNotesList(list);
    setNotesLoadFailed(false);
  };

  useEffect(() => {
    if (!id) return;
    let isMounted = true;

    // P2d-19: a failed notes load must not look like "no notes"
    Promise.all([
      getOrderById(id),
      getInternalNotes("order", id).catch(() => {
        if (isMounted) setNotesLoadFailed(true);
        return [] as InternalNote[];
      }),
    ])
      .then(([data, notes]) => {
        if (isMounted && data) {
          setOrder(data);
          setSelectedStatus(data.status || "pending");
          setCarrier(data.carrier || "other");
          setTrackingNumber(data.trackingNumber || "");
          setNotesList(notes);

          const emailToFetch = data.customerEmail || data.customer?.email;
          if (emailToFetch) {
            getCustomerByEmail(emailToFetch)
              .then((c) => {
                if (isMounted) {
                  setCustomerSummary(c);
                  setCustomerCategory(c.category);
                }
              })
              .catch(() => {
                if (isMounted) {
                  setCustomerCategory(calculateCustomerCategory([data]));
                }
              });
          } else if (isMounted) {
            setCustomerCategory(calculateCustomerCategory([data]));
          }
        }
      })
      .catch((err: unknown) => {
        console.error("خطأ أثناء جلب تفاصيل الطلب:", logSafe(err));
        if (isMounted) {
          const msg = err instanceof Error ? err.message : tr("auto.5f8848de");
          showError(msg);
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [id, showError]);

  const handleStatusChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;

    if (selectedStatus === order.status) {
      showError(tr("auto.d7340202"));
      return;
    }

    setIsUpdatingStatus(true);
    try {
      const updatedOrder = await updateOrderStatus(order.id, selectedStatus);
      setOrder(updatedOrder);
      showSuccess(tr("auto.715ce269", { v0: ORDER_STATUS_LABELS[selectedStatus] }));
      // P3-8 / 2c-A-03: the status endpoint takes no note, so the note the operator typed is kept as an internal note
      // of the order instead of being collected and thrown away.
      const note = statusNote.trim();
      if (note) {
        try {
          await createInternalNote("order", order.id, `[${ORDER_STATUS_LABELS[selectedStatus]}] ${note}`);
          await loadInternalNotes(order.id);
        } catch (noteErr: unknown) {
          console.error("تعذر حفظ ملاحظة تغيير الحالة:", logSafe(noteErr));
          showError(tr("statusNote.saveFailed"));
        }
      }
      setStatusNote("");
    } catch (err: unknown) {
      console.error("خطأ أثناء تحديث حالة الطلب:", logSafe(err));
      const msg = err instanceof Error ? err.message : tr("auto.7ba1bf19");
      showError(msg);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleCopyTrackingNumber = async () => {
    if (!order?.trackingNumber) return;
    if (!(await copyText(order.trackingNumber))) {
      showError(tr("clipboard.failed"));
      return;
    }
    setIsCopied(true);
    showSuccess(tr("auto.0aa09611"));
    setTimeout(() => setIsCopied(false), 2000);
  };

  const handleAddInternalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !newNoteText.trim()) return;

    setIsSavingInternalNotes(true);
    try {
      await createInternalNote("order", order.id, newNoteText.trim());
      setNewNoteText("");
      showSuccess(tr("auto.b9725243"));
      await loadInternalNotes(order.id);
    } catch (err: unknown) {
      console.error("خطأ أثناء إضافة الملاحظة الداخلية:", logSafe(err));
      const msg = err instanceof Error ? err.message : tr("auto.b4f088af");
      showError(msg);
    } finally {
      setIsSavingInternalNotes(false);
    }
  };

  const handleEditInternalNote = async (noteId: string) => {
    if (!order || !editingNoteText.trim()) return;

    setIsUpdatingNote(true);
    try {
      await updateInternalNote(noteId, editingNoteText.trim());
      setEditingNoteId(null);
      setEditingNoteText("");
      showSuccess(tr("auto.762bcd7f"));
      await loadInternalNotes(order.id);
    } catch (err: unknown) {
      console.error("خطأ أثناء تعديل الملاحظة الداخلية:", logSafe(err));
      const msg = err instanceof Error ? err.message : tr("auto.e7fb3282");
      showError(msg);
    } finally {
      setIsUpdatingNote(false);
    }
  };

  const handleDeleteInternalNote = async (noteId: string) => {
    if (!order) return;

    try {
      await deleteInternalNote(noteId);
      showSuccess(tr("auto.aa4ccbfd"));
      await loadInternalNotes(order.id);
    } catch (err: unknown) {
      console.error("خطأ أثناء حذف الملاحظة الداخلية:", logSafe(err));
      const msg = err instanceof Error ? err.message : tr("auto.16cee632");
      showError(msg);
    }
  };

  const handleSaveShippingInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;

    const payload: {
      carrier?: string;
      trackingNumber?: string;
    } = {};

    const trimmedCarrier = carrier.trim();
    const trimmedTrackingNumber = trackingNumber.trim();

    if (trimmedCarrier !== (order.carrier || "other")) {
      payload.carrier = trimmedCarrier;
    }
    if (trimmedTrackingNumber !== (order.trackingNumber || "")) {
      payload.trackingNumber = trimmedTrackingNumber;
    }

    if (Object.keys(payload).length === 0) {
      showError(tr("auto.93ed0fed"));
      return;
    }

    setIsUpdatingShipping(true);
    try {
      await updateOrderShippingInfo(order.id, payload);
      const refreshedOrder = await getOrderById(order.id);
      setOrder(refreshedOrder);
      setCarrier(refreshedOrder.carrier || "other");
      setTrackingNumber(refreshedOrder.trackingNumber || "");
      showSuccess(tr("auto.97d79104"));
    } catch (err: unknown) {
      console.error("خطأ أثناء تحديث بيانات الشحن:", logSafe(err));
      const msg = err instanceof Error ? err.message : tr("auto.fefd0290");
      showError(msg);
    } finally {
      setIsUpdatingShipping(false);
    }
  };

  const handleShare = async () => {
    if (!order) return;
    const lines = [
      `${tr("auto.11df81d0")} ${order.orderNumber || order.id}`,
      [order.customerName, order.shippingPhone].filter(Boolean).join(" - "),
      ...(order.items || []).map(
        (item) =>
          `• ${item.productVariant?.product?.name || item.name || "-"} (${item.productVariant?.sku || item.sku || "-"}) ×${Number(item.quantity ?? 0)}`,
      ),
      `${Number(order.totalAmount || 0)} ${order.currency || tr("auto.5c54bb48")}`,
    ].filter(Boolean);
    const result = await shareText(`RIVÉ ${order.orderNumber || ""}`, lines.join("\n"));
    if (result === "copied") showSuccess(tr("appReports.copied"));
    else if (result === "failed") showError(tr("appReports.shareFailed"));
  };

  const handlePrintInvoice = () => {
    window.print();
  };

  const handleMarkCodCollected = async () => {
    if (!order) return;

    setIsMarkingCodCollected(true);
    try {
      const updatedOrder = await markCodCollected(order.id);
      setOrder(updatedOrder);
      showSuccess(tr("auto.9653b3d6"));
    } catch (err: unknown) {
      console.error("خطأ أثناء تسجيل تحصيل مبلغ COD:", logSafe(err));
      const msg = err instanceof Error ? err.message : tr("auto.f0a03bd7");
      showError(msg);
    } finally {
      setIsMarkingCodCollected(false);
    }
  };

  /** يعيد تحميل الطلب من السيرفر بعد أي محاولة استرداد (طلب قراءة فقط، آمن). */
  const reloadOrderAfterRefund = async (orderId: string) => {
    try {
      const fresh = await getOrderById(orderId);
      setOrder(fresh);
      setSelectedStatus(fresh.status);
    } catch (err: unknown) {
      console.error("تعذر إعادة تحميل الطلب بعد الاسترداد:", logSafe(err));
    }
  };

  const describeRefundOutcome = (
    outcome: RefundOutcome,
    amount: number,
    currency: string,
  ): { tone: "success" | "warning" | "error"; message: string } => {
    switch (outcome.kind) {
      case "confirmed":
        return {
          tone: "success",
          message: tr("refundOutcome.confirmed", {
            v0: outcome.refundedAmount ?? amount,
            v1: currency,
          }),
        };
      case "failed":
        return { tone: "error", message: tr("refundOutcome.failed") };
      case "unknown":
        return { tone: "warning", message: tr("refundOutcome.unknown") };
      case "in_progress":
        return { tone: "warning", message: tr("refundOutcome.inProgress") };
      case "already_refunded":
        return { tone: "warning", message: tr("refundOutcome.alreadyRefunded") };
      case "key_reused":
        return { tone: "error", message: tr("refundOutcome.keyReused") };
      case "rejected":
        return {
          tone: "error",
          message: tr("refundOutcome.rejectedWithReason", { v0: outcome.message || tr("refundOutcome.rejected") }),
        };
      default:
        return { tone: "warning", message: tr("refundOutcome.ambiguous") };
    }
  };

  const handleConfirmRefund = async () => {
    // The order shown must be the order in the URL (it is still the previous one while the
    // next one loads), and only one refund request may run at a time.
    if (!order || order.id !== id || refundInFlight.current || !canRefund) return;
    // Phase 4B: an open attempt (UNKNOWN / PENDING / PROCESSING) must be settled first; the
    // server refuses a new refund anyway, this just avoids sending one.
    if (order.refunds?.some((r) => ACTIVE_REFUND_STATES.includes(r.status))) return;
    // Phase 4C: the backend said the refund is not available now (e.g. no approved return).
    if (refundUnavailableReason(order)) return;
    refundInFlight.current = true;

    const orderId = order.id;
    const orderNumber = order.orderNumber;
    const refundAmt = Number(order.totalAmount || 0);
    const currency = order.currency || tr("auto.5c54bb48");
    let key = refundKeys.current.get(orderId);
    if (!key) {
      try {
        key = createRefundIdempotencyKey();
      } catch {
        // No secure randomness (the only way a key can fail): nothing is sent, no weaker key is made.
        refundInFlight.current = false;
        showError(tr("refundOutcome.secureIdUnavailable"));
        return;
      }
      refundKeys.current.set(orderId, key);
    }
    setIsRefunding(true);
    try {
      // لا إعادة إرسال تلقائية أبدًا: نتيجة واحدة لكل نقرة.
      // Batch 3.2 (P2-A-003): no amount is sent. The server decides it: the whole order before shipping, the value of
      // the approved return's items after it. The message below shows what the server says it refunded.
      const outcome = await refundOrder(orderId, undefined, key);
      // نتيجة نهائية (أو مفتاح مرفوض) = مفتاح جديد للمحاولة القادمة. غير مؤكدة = نفس المفتاح.
      if (["confirmed", "failed", "rejected", "already_refunded", "key_reused"].includes(outcome.kind)) {
        refundKeys.current.delete(orderId);
      }
      const notice = describeRefundOutcome(outcome, refundAmt, currency);
      if (currentOrderIdRef.current !== orderId) {
        // The admin moved to another order meanwhile: tell them, but leave this page alone.
        const text = tr("refundOutcome.forOtherOrder", { v0: orderNumber, v1: notice.message });
        if (notice.tone === "success") showSuccess(text);
        else showError(text);
        return;
      }
      setRefundNotice(notice);
      if (notice.tone === "success") showSuccess(notice.message);
      else showError(notice.message);
      setIsRefundModalOpen(false);
      await reloadOrderAfterRefund(orderId);
    } finally {
      refundInFlight.current = false;
      setIsRefunding(false);
    }
  };

  /** An open refund attempt blocks a new refund until it is settled (Phase 4B). */
  const activeRefund = order?.refunds?.find((r) => ACTIVE_REFUND_STATES.includes(r.status));
  /** Why the Refund action cannot be used now (Phase 4C: from the backend's eligibility), or null. */
  const refundBlockedReason = order
    ? activeRefund
      ? tr("refunds.orderPanel.blocked")
      : refundUnavailableReason(order)
    : null;
  const latestReturn = order?.returns?.[0];

  /** After a return step: tell the admin, then reload the order (returns and eligibility) from the server. */
  const handleReturnStep = async () => {
    showSuccess(tr("appReturns.updated"));
    if (order) await reloadOrderAfterRefund(order.id);
  };

  /** After a resolution answer: show it, then reload the order (and the nav badge) from the server. */
  const handleRefundResolved = (outcome: ResolveRefundOutcome) => {
    if (outcome.kind === "resolved") {
      showSuccess(tr(outcome.status === "CONFIRMED" ? "refunds.resolve.doneConfirmed" : "refunds.resolve.doneFailed"));
    } else {
      showError(outcome.message);
    }
    window.dispatchEvent(new Event(REFUNDS_CHANGED_EVENT));
    if (order) void reloadOrderAfterRefund(order.id);
  };

  if (isLoading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center">
        <LoadingSpinner />
        <p className="text-xs text-warm-gray mt-3">{tr("auto.c42d2690")}</p>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="bg-surface rounded-2xl p-8 text-center border border-slate-200 space-y-4">
        <XCircle className="w-12 h-12 text-burgundy mx-auto" />
        <h2 className="font-heading text-lg font-bold text-charcoal">{tr("auto.6e3a209c")}</h2>
        <p className="text-xs text-warm-gray">{tr("auto.57ddc5b7")}</p>
        <button
          onClick={() => navigate("/dashboard/orders")}
          className="btn-primary text-xs inline-flex items-center gap-2"
        >
          <ArrowRight className="w-4 h-4" />
          {tr("auto.b66e77be")}
        </button>
      </div>
    );
  }

  const handleConfirmDelete = async () => {
    if (!order) return;
    setIsDeletingOrder(true);
    try {
      await deleteOrder(order.id);
      showSuccess(tr("orders.deleteSuccess", { number: order.orderNumber || "" }));
      navigate("/dashboard/orders", { replace: true });
    } catch (err: unknown) {
      showError(err instanceof Error ? err.message : tr("orders.deleteFailed"));
      setIsDeletingOrder(false);
    }
  };

  return (
    <div className="space-y-6">
      <ConfirmationModal
        isOpen={isDeleteModalOpen}
        title={tr("orders.deleteTitle")}
        message={tr("orders.deleteMessage", { number: order.orderNumber || "" })}
        confirmText={tr("orders.deleteConfirm")}
        cancelText={tr("auto.1ae111f7")}
        requireDoubleConfirmation
        requiredConfirmationWord={tr("orders.deleteWord")}
        isLoading={isDeletingOrder}
        onConfirm={handleConfirmDelete}
        onClose={() => {
          if (!isDeletingOrder) setIsDeleteModalOpen(false);
        }}
      />
      {resolvingRefund && (
        <RefundResolveDialog
          refund={resolvingRefund}
          onClose={() => setResolvingRefund(null)}
          onFinished={handleRefundResolved}
        />
      )}
      <ConfirmationModal
        isOpen={isRefundModalOpen}
        title={tr("auto.cdac2456")}
        message={
          order.refundEligibility?.returnId
            ? // Refund for an approved return: the server works out the amount from the returned items,
              // which can be less than the order total, so no amount is promised here.
              tr("refundOutcome.confirmReturnBased", { v0: order.customerName || order.customer?.name || "-" })
            : tr("auto.f672ee6c", {
                v0: Number(order.totalAmount || 0),
                v1: order.currency || tr("auto.5c54bb48"),
                v2: order.customerName || order.customer?.name || "-",
              })
        }
        confirmText={tr("auto.b4bc83ad")}
        cancelText={tr("auto.1ae111f7")}
        isLoading={isRefunding}
        onConfirm={handleConfirmRefund}
        onClose={() => {
          if (!isRefunding) setIsRefundModalOpen(false);
        }}
      />

      <div className="space-y-6">
        <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to="/dashboard/orders"
              className="p-2 rounded-xl bg-surface border border-slate-200 text-charcoal hover:bg-ivory transition-colors"
              title={tr("auto.2b1d4ff8")}
            >
              <ArrowRight className="w-5 h-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-heading text-xl font-bold text-charcoal dark:text-white">
                  {tr("auto.11df81d0")} {order.orderNumber || "-"}
                </h1>
                <StatusBadge status={order.status} label={ORDER_STATUS_LABELS[order.status] || order.status} />
                {isHighValueOrderNeedingReview(order, alertSettings) && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-full bg-amber-gold/10 text-amber-gold border border-amber-gold/30">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{tr("auto.cd3f7904")}</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-warm-gray dark:text-slate-400 mt-0.5">
                {tr("auto.c1a67c6d")}{" "}
                {order.createdAt
                  ? new Date(order.createdAt).toLocaleDateString(locale(), {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : "-"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={handlePrintInvoice} className="btn-secondary text-xs flex items-center gap-2">
              <Printer className="w-4 h-4" />
              <span>{tr("auto.31a4bd8c")}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              className="btn-secondary text-xs flex items-center gap-2"
            >
              <Share2 className="w-4 h-4" />
              <span>{tr("appReports.share")}</span>
            </button>
            {canDeleteOrder && (
              <button
                onClick={() => setIsDeleteModalOpen(true)}
                className="btn-secondary text-xs flex items-center gap-2 text-[#A94438] border-[#A94438]/30 hover:bg-[#A94438]/10"
              >
                <Trash2 className="w-4 h-4" />
                <span>{tr("orders.deleteButton")}</span>
              </button>
            )}
          </div>
        </div>

        {isHighValueOrderNeedingReview(order, alertSettings) && (
          <div className="print:hidden p-4 rounded-2xl bg-amber-gold/10 border border-amber-gold/30 text-amber-gold text-xs flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-sm mb-0.5">{tr("auto.c2c24630")}</p>
              <p className="leading-relaxed text-charcoal dark:text-slate-200">
                {tr("auto.20e8f74b")}
                {Number(order.totalAmount || 0)} {order.currency || tr("auto.5c54bb48")}
                {tr("auto.d57ad3aa")}
                {alertSettings.highOrderValueThreshold} {order.currency || tr("auto.5c54bb48")}).
              </p>
            </div>
          </div>
        )}

        {storeSettings && storeSettings.storeName && (
          <div className="bg-charcoal text-white p-6 rounded-2xl border border-gold/30 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <h2 className="font-heading text-lg font-bold text-gold">{storeSettings.storeName}</h2>
            </div>
          </div>
        )}

        <div className="printable-area grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-surface rounded-2xl shadow-xs border border-slate-200/80 p-6 overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4 mb-4">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-charcoal" />
                  <h2 className="font-heading text-base font-bold text-charcoal">{tr("auto.7b59039e")}</h2>
                </div>

                <div className="flex items-center gap-2">
                  {(() => {
                    const pm = (order.paymentMethod || "").toLowerCase();
                    const isCodOrder = pm === "cod" || pm === "cash_on_delivery" || pm === "cash-on-delivery";
                    const isShippedOrDelivered = order.status === "shipped" || order.status === "delivered";
                    const isUnpaid = order.paymentStatus?.toLowerCase() !== "paid";
                    const showCodCollectedBtn = canConfirmPayment && isCodOrder && isShippedOrDelivered && isUnpaid;

                    if (!showCodCollectedBtn) return null;
                    return (
                      <button
                        onClick={handleMarkCodCollected}
                        disabled={isMarkingCodCollected}
                        className="btn-primary text-xs flex items-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{isMarkingCodCollected ? tr("auto.ad7cb41f") : tr("auto.f0d1541a")}</span>
                      </button>
                    );
                  })()}

                  {order.paymentStatus === "paid" && isCardPayment(order.paymentMethod) && (
                    <button
                      onClick={() => setIsRefundModalOpen(true)}
                      data-testid="order-refund-button"
                      disabled={isRefunding || Boolean(refundBlockedReason) || !canRefund}
                      title={!canRefund ? tr("refunds.refundNoPermission") : (refundBlockedReason ?? undefined)}
                      className="btn-secondary text-xs flex items-center gap-2"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>{tr("auto.fd50fc06")}</span>
                    </button>
                  )}
                </div>
              </div>

              {refundNotice && (
                <div
                  data-testid="refund-outcome"
                  data-tone={refundNotice.tone}
                  role={refundNotice.tone === "success" ? "status" : "alert"}
                  className={`mb-4 flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                    refundNotice.tone === "success"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : refundNotice.tone === "warning"
                        ? "border-amber-300 bg-amber-50 text-amber-900"
                        : "border-red-200 bg-red-50 text-red-900"
                  }`}
                >
                  <p className="leading-relaxed">{refundNotice.message}</p>
                  <button
                    type="button"
                    onClick={() => setRefundNotice(null)}
                    className="shrink-0 font-bold"
                    aria-label={tr("refundOutcome.dismiss")}
                  >
                    ×
                  </button>
                </div>
              )}

              {order.refunds && order.refunds.length > 0 && (
                <section
                  className="mb-4 space-y-2"
                  data-testid="order-refund-attempts"
                  aria-labelledby="order-refunds-title"
                >
                  <h3 id="order-refunds-title" className="text-xs font-bold text-charcoal dark:text-white">
                    {tr("refunds.orderPanel.title", { v0: order.refunds.length })}
                  </h3>
                  {activeRefund && (
                    <p className="text-xs text-amber-gold font-semibold" data-testid="order-refund-blocked">
                      {tr("refunds.orderPanel.blocked")}{" "}
                      <Link to="/dashboard/refunds?filter=needs_review" className="underline">
                        {tr("refunds.orderPanel.openList")}
                      </Link>
                    </p>
                  )}
                  {order.refunds.map((r) => (
                    <RefundAttemptCard
                      key={r.id}
                      refund={r}
                      showOrder={false}
                      actions={
                        r.status === "UNKNOWN" && canResolveRefunds ? (
                          <button type="button" className="btn-primary text-xs" onClick={() => setResolvingRefund(r)}>
                            {tr("refunds.resolveButton")}
                          </button>
                        ) : undefined
                      }
                    />
                  ))}
                </section>
              )}

              {refundBlockedReason &&
                !activeRefund &&
                order.paymentStatus === "paid" &&
                isCardPayment(order.paymentMethod) && (
                  <p className="mb-4 text-xs text-amber-gold font-semibold" data-testid="refund-unavailable">
                    {refundBlockedReason}
                  </p>
                )}

              {latestReturn && (
                <section
                  className="mb-4 space-y-2 rounded-xl border border-slate-200 dark:border-slate-700 p-4"
                  data-testid="order-return-panel"
                  data-status={latestReturn.status}
                  aria-labelledby="order-return-title"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 id="order-return-title" className="text-xs font-bold text-charcoal dark:text-white">
                      {tr(`appReturns.type${latestReturn.type}`)}
                    </h3>
                    <span
                      className="text-xs px-2 py-0.5 rounded-lg bg-ivory text-warm-gray"
                      data-testid="order-return-status"
                    >
                      {tr(`appReturns.status${latestReturn.status}`)}
                    </span>
                    <Link to="/dashboard/returns" className="text-xs underline text-warm-gray ms-auto">
                      {tr("appReturns.nav")}
                    </Link>
                  </div>
                  <p className="text-xs text-charcoal dark:text-slate-300">{latestReturn.reason}</p>
                  <ReturnSummary row={latestReturn} />
                  <ReturnActions
                    key={latestReturn.id}
                    row={{
                      ...latestReturn,
                      order: latestReturn.order ?? {
                        id: order.id,
                        orderNumber: order.orderNumber,
                        customerName: null,
                        shippingPhone: null,
                        totalAmount: order.totalAmount,
                        status: order.status,
                      },
                    }}
                    onDone={handleReturnStep}
                    onError={showError}
                  />
                </section>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="bg-ivory p-4 rounded-xl border border-slate-100 space-y-2">
                  <p className="text-warm-gray">{tr("auto.ee403951")}</p>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={order.paymentStatus || "pending"} />
                  </div>
                </div>

                <div className="bg-ivory p-4 rounded-xl border border-slate-100 space-y-2">
                  <p className="text-warm-gray">{tr("auto.118ea15e")}</p>
                  <p className="font-bold text-charcoal">
                    {(() => {
                      const pm = (order.paymentMethod || "").toLowerCase();
                      const isCodOrder = pm === "cod" || pm === "cash_on_delivery" || pm === "cash-on-delivery";
                      if (pm === "instapay") return tr("transferPayments.methodInstapay");
                      if (pm === "vodafone_cash") return tr("transferPayments.methodVodafoneCash");
                      return isCodOrder ? tr("auto.57e4252c") : order.paymentMethod || tr("auto.50a579f3");
                    })()}
                  </p>
                </div>

                {(order.paymobTransactionId || order.stripePaymentIntentId) && (
                  <div className="bg-ivory p-4 rounded-xl border border-slate-100 space-y-1 md:col-span-2">
                    <p className="text-warm-gray">{tr("auto.3ad55412")}</p>
                    <p className="font-mono text-charcoal font-semibold dir-ltr text-right">
                      {order.paymobTransactionId || order.stripePaymentIntentId}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <TransferProofCard
              order={order}
              canConfirm={canConfirmPayment}
              onUpdated={(updated) => {
                setOrder(updated);
                setSelectedStatus(updated.status);
              }}
            />

            <div className="bg-surface rounded-2xl shadow-xs border border-slate-200/80 p-6 overflow-hidden">
              <h2 className="font-heading text-base font-bold text-charcoal flex items-center gap-2 mb-4 border-b border-slate-100 pb-3">
                <Package className="w-5 h-5 text-charcoal" />
                {tr("auto.339a4299")}
                {order.items.length})
              </h2>

              <div className="overflow-x-auto" tabIndex={0}>
                <table className="w-full text-right text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-warm-gray font-medium bg-ivory">
                      <th className="py-3 px-4">{tr("auto.e91b56f1")}</th>
                      <th className="py-3 px-4 text-center">{tr("auto.78e0d76f")}</th>
                      <th className="py-3 px-4 text-center">{tr("auto.b6aa0c7d")}</th>
                      <th className="py-3 px-4 text-center">{tr("auto.a9513440")}</th>
                      <th className="py-3 px-4 text-left">{tr("auto.413c51af")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-charcoal">
                    {order.items.map((item) => {
                      const itemName = item.productVariant?.product?.name || item.name || "-";
                      const itemSku = item.productVariant?.sku || item.sku || "-";
                      const uPrice = Number(item.unitPrice ?? item.price ?? 0);
                      const qty = Number(item.quantity ?? 0);
                      const tPrice = Number(item.totalPrice ?? uPrice * qty);

                      return (
                        <tr key={item.id} className="hover:bg-ivory/60 transition-colors">
                          <td className="py-3.5 px-4 font-bold text-charcoal">{itemName}</td>
                          <td className="py-3.5 px-4 text-center text-xs text-warm-gray">{itemSku}</td>
                          <td className="py-3.5 px-4 text-center">
                            {uPrice} {order.currency || tr("auto.5c54bb48")}
                          </td>
                          <td className="py-3.5 px-4 text-center font-bold text-charcoal">{qty}</td>
                          <td className="py-3.5 px-4 text-left font-bold text-charcoal">
                            {tPrice} {order.currency || tr("auto.5c54bb48")}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-200/80 flex flex-col items-end gap-2 text-sm">
                <div className="flex justify-between w-full max-w-xs text-warm-gray">
                  <span>{tr("auto.f6c68aa5")}</span>
                  <span className="font-bold text-charcoal">
                    {Number(order.subtotal ?? order.totalAmount ?? 0)} {order.currency || tr("auto.5c54bb48")}
                  </span>
                </div>
                {Number(order.discount || 0) > 0 && (
                  <div className="flex justify-between w-full max-w-xs text-warm-gray">
                    <span>{tr("auto.53849bd7")}</span>
                    <span className="font-bold text-emerald-600">
                      -{Number(order.discount)} {order.currency || tr("auto.5c54bb48")}
                    </span>
                  </div>
                )}
                {Number(order.codFee || 0) > 0 && (
                  <div className="flex justify-between w-full max-w-xs text-warm-gray">
                    <span>{tr("auto.8df3e698")}</span>
                    <span className="font-bold text-charcoal">
                      {Number(order.codFee)} {order.currency || tr("auto.5c54bb48")}
                    </span>
                  </div>
                )}
                <div className="flex justify-between w-full max-w-xs text-warm-gray">
                  <span>{tr("auto.f6c5f6a9")}</span>
                  <span className="font-bold text-sage">
                    {Number(order.shippingFee || 0) > 0
                      ? `${Number(order.shippingFee)} ${order.currency || tr("auto.5c54bb48")}`
                      : tr("auto.67c20675")}
                  </span>
                </div>
                <div className="flex justify-between w-full max-w-xs text-base font-bold text-charcoal pt-2 border-t border-slate-200">
                  <span>{tr("auto.b56270d9")}</span>
                  <span className="text-charcoal dark:text-gold">
                    {Number(order.totalAmount || 0)} {order.currency || tr("auto.5c54bb48")}
                  </span>
                </div>
              </div>
            </div>

            {canSeeProfit && order.id && <OrderProfitCard orderId={order.id} />}

            <div className="bg-surface rounded-2xl shadow-xs border border-slate-200/80 p-6">
              <h2 className="font-heading text-base font-bold text-charcoal flex items-center gap-2 mb-4 border-b border-slate-100 pb-3">
                <Clock className="w-5 h-5 text-charcoal" />
                {tr("auto.ae769241")}
              </h2>

              {order.history && order.history.length > 0 ? (
                <div className="relative border-r-2 border-slate-200 mr-3 space-y-6 py-2">
                  {order.history.map((item, index) => (
                    <div key={item.id || index} className="relative pr-6">
                      <div
                        className={`absolute -right-[11px] top-1 w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] ${
                          index === 0 ? "bg-charcoal ring-4 ring-gold/20" : "bg-slate-300"
                        }`}
                      >
                        ✓
                      </div>

                      <div className="bg-ivory rounded-xl p-3 border border-slate-100 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <StatusBadge
                            status={item.status}
                            label={item.statusLabel || ORDER_STATUS_LABELS[item.status]}
                          />
                          <span className="text-[11px] text-warm-gray flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {new Date(item.timestamp).toLocaleString(locale())}
                          </span>
                        </div>
                        {item.note && (
                          <p className="text-xs text-charcoal mt-1 bg-surface p-2 rounded-lg border border-slate-100">
                            {item.note}
                          </p>
                        )}
                        {item.changedBy && (
                          <span className="text-[10px] text-warm-gray block pt-0.5">
                            {tr("auto.0732116f")} {formatUserDisplay(item.changedBy)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-warm-gray text-center py-4">{tr("auto.542d2ac2")}</p>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="print:hidden bg-surface rounded-2xl shadow-xs border border-gold/30 p-6 space-y-4">
              <h2 className="font-heading text-base font-bold text-charcoal flex items-center gap-2 border-b border-slate-100 pb-2">
                <ShieldAlert className="w-5 h-5 text-amber-gold" />
                <span>
                  {tr("auto.cf66e6b1")}
                  {notesList.length})
                </span>
              </h2>
              <p className="text-[11px] text-warm-gray">{tr("auto.5a0f4078")}</p>

              <form onSubmit={handleAddInternalNote} className="space-y-3">
                <textarea
                  rows={2}
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder={tr("auto.dd51d782")}
                  className="w-full px-3 py-2 bg-ivory border border-slate-200 rounded-xl text-xs text-charcoal focus:outline-none focus:border-gold placeholder-slate-400"
                />
                <button
                  type="submit"
                  disabled={isSavingInternalNotes || !newNoteText.trim()}
                  className="w-full btn-primary py-2 text-xs flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSavingInternalNotes ? tr("auto.0ca4319b") : tr("auto.1552e5f5")}</span>
                </button>
              </form>

              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                {notesList.length === 0 && notesLoadFailed ? (
                  <p role="alert" className="text-xs text-red-600 text-center py-2">
                    {tr("p39.notesLoadFailed")}
                  </p>
                ) : notesList.length === 0 ? (
                  <p className="text-xs text-warm-gray text-center italic py-2">{tr("auto.ffcc48f9")}</p>
                ) : (
                  notesList.map((n) => {
                    const noteContent = n.note || n.notes || n.content || "";
                    const noteAuthor = formatUserDisplay(n.createdBy);
                    const isEditing = editingNoteId === n.id;

                    return (
                      <div key={n.id} className="p-3 bg-ivory rounded-xl border border-slate-200 space-y-2 text-xs">
                        {isEditing ? (
                          <div className="space-y-2">
                            <textarea
                              rows={2}
                              value={editingNoteText}
                              onChange={(e) => setEditingNoteText(e.target.value)}
                              className="w-full p-2 bg-surface border border-slate-300 rounded-lg text-xs text-charcoal focus:outline-none focus:border-gold"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNoteId(null);
                                  setEditingNoteText("");
                                }}
                                className="btn-secondary text-[11px] py-1 px-2.5"
                              >
                                {tr("auto.e776b020")}
                              </button>
                              <button
                                type="button"
                                disabled={isUpdatingNote || !editingNoteText.trim()}
                                onClick={() => handleEditInternalNote(n.id)}
                                className="btn-primary text-[11px] py-1 px-2.5"
                              >
                                {tr("auto.56ee6e0d")}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <p className="text-charcoal dark:text-slate-200 leading-relaxed font-medium">
                              {noteContent}
                            </p>
                            <div className="flex items-center justify-between text-[10px] text-warm-gray pt-1 border-t border-slate-200/60">
                              <span>
                                {n.createdAt ? new Date(n.createdAt).toLocaleString(locale()) : "—"}
                                {noteAuthor !== "-" && ` • ${noteAuthor}`}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingNoteId(n.id);
                                    setEditingNoteText(noteContent);
                                  }}
                                  className="text-charcoal hover:text-gold underline font-bold"
                                >
                                  {tr("auto.b4f76c3a")}
                                </button>
                                <span>•</span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteInternalNote(n.id)}
                                  className="text-burgundy hover:underline font-bold"
                                >
                                  {tr("auto.2d2bbdc2")}
                                </button>
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="print:hidden bg-surface rounded-2xl shadow-xs border border-slate-200/80 p-6 space-y-4">
              <h2 className="font-heading text-base font-bold text-charcoal flex items-center gap-2 border-b border-slate-100 pb-3">
                <Tag className="w-5 h-5 text-charcoal" />
                {tr("auto.ea4bb397")}
              </h2>

              <form onSubmit={handleStatusChange} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-warm-gray mb-1.5">{tr("auto.2ab0874f")}</label>
                  <select
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value as OrderStatus)}
                    className="w-full px-3 py-2 bg-ivory border border-slate-200 rounded-xl text-xs font-medium text-charcoal focus:outline-none focus:border-gold"
                  >
                    {getSelectableOrderStatuses(order.status, order).map((st) => (
                      <option key={st.value} value={st.value}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                  {getSelectableOrderStatuses(order.status, order).length <= 1 && (
                    <p className="mt-1.5 text-[11px] text-warm-gray">{tr("auto.38d358da")}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-warm-gray mb-1.5">{tr("auto.bed11cbc")}</label>
                  <textarea
                    rows={2}
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder={tr("auto.920f51f5")}
                    className="w-full px-3 py-2 bg-ivory border border-slate-200 rounded-xl text-xs text-charcoal focus:outline-none focus:border-gold placeholder-slate-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isUpdatingStatus || selectedStatus === order.status}
                  className="w-full btn-primary py-2 text-xs flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isUpdatingStatus ? (
                    <span>{tr("auto.e217243c")}</span>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>{tr("auto.eb48d7b0")}</span>
                    </>
                  )}
                </button>
              </form>
            </div>

            <div className="bg-surface rounded-2xl shadow-xs border border-slate-200/80 p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="font-heading text-base font-bold text-charcoal flex items-center gap-2">
                  <User className="w-5 h-5 text-charcoal" />
                  {tr("auto.43afc69a")}
                </h2>
                {customerCategory && <CustomerBadge category={customerCategory} />}
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center gap-3">
                  <User className="w-4 h-4 text-warm-gray shrink-0" />
                  <div>
                    <p className="text-[10px] text-warm-gray">{tr("auto.9de8ce86")}</p>
                    <p className="font-bold text-charcoal">{order.customerName || order.customer?.name || "-"}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-warm-gray shrink-0" />
                  <div>
                    <p className="text-[10px] text-warm-gray">{tr("auto.0915ef8e")}</p>
                    <p className="font-bold text-charcoal">{order.customerEmail || order.customer?.email || "-"}</p>
                  </div>
                </div>

                {(order.shippingPhone || order.customer?.phone) && (
                  <div className="flex items-center gap-3">
                    <Phone className="w-4 h-4 text-warm-gray shrink-0" />
                    <div>
                      <p className="text-[10px] text-warm-gray">{tr("auto.211cce4c")}</p>
                      <p className="font-bold text-charcoal dir-ltr text-right">
                        {order.shippingPhone || order.customer?.phone}
                      </p>
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
                  {canOpenReturn && ["SHIPPED", "DELIVERED"].includes(String(order.status).toUpperCase()) && (
                    <Link
                      to={`/dashboard/returns?order=${encodeURIComponent(order.orderNumber || order.id)}`}
                      className="btn-secondary text-xs flex items-center justify-center gap-2 py-2 print:hidden"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      <span>{tr("appReturns.openForOrder")}</span>
                    </Link>
                  )}
                  {whatsAppLink(order.shippingPhone || order.customer?.phone) && (
                    <a
                      href={whatsAppLink(order.shippingPhone || order.customer?.phone) ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary text-xs flex items-center justify-center gap-2 py-2 print:hidden"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>{tr("appStock.whatsapp")}</span>
                    </a>
                  )}
                  {canUpdateCustomer && (order.customerEmail || order.customer?.email) && (
                    <button
                      onClick={() => setIsSendMessageModalOpen(true)}
                      className="btn-primary text-xs flex items-center justify-center gap-2 py-2"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{tr("auto.47a0cfd4")}</span>
                    </button>
                  )}

                  {(order.customerEmail || order.customer?.email) && (
                    <Link
                      to={`/dashboard/customers/${encodeURIComponent(order.customerEmail || order.customer?.email || "")}`}
                      className="text-center text-xs font-semibold text-charcoal hover:text-gold hover:underline"
                    >
                      {tr("auto.ac3bd186")}
                    </Link>
                  )}
                </div>
              </div>
            </div>

            <SendMessageModal
              isOpen={isSendMessageModalOpen}
              customerId={customerSummary?.id || ""}
              customerName={order.customerName || order.customer?.name || "-"}
              customerEmail={order.customerEmail || order.customer?.email || ""}
              onClose={() => setIsSendMessageModalOpen(false)}
            />

            {(order.shippingAddress || order.shippingCity || order.shippingCountry) && (
              <div className="bg-surface rounded-2xl shadow-xs border border-slate-200/80 p-6 space-y-4">
                <h2 className="font-heading text-base font-bold text-charcoal flex items-center gap-2 border-b border-slate-100 pb-3">
                  <MapPin className="w-5 h-5 text-charcoal" />
                  {tr("auto.4b497426")}
                </h2>

                <div className="space-y-2 text-xs text-charcoal">
                  <p className="font-bold">
                    {typeof order.shippingAddress === "string"
                      ? order.shippingAddress
                      : order.shippingAddress?.street || "-"}
                  </p>
                  <p>
                    {order.shippingCity ||
                      (typeof order.shippingAddress === "object" ? order.shippingAddress?.city : "") ||
                      "-"}
                    {order.shippingCountry ||
                    (typeof order.shippingAddress === "object" ? order.shippingAddress?.country : "")
                      ? tr("auto.3b9af230", {
                          v0:
                            order.shippingCountry ||
                            (typeof order.shippingAddress === "object" ? order.shippingAddress?.country : ""),
                        })
                      : ""}
                  </p>
                  {(order.shippingZipCode ||
                    (typeof order.shippingAddress === "object" && order.shippingAddress?.postalCode)) && (
                    <p className="text-warm-gray">
                      {tr("auto.7dbde9ab")}{" "}
                      {order.shippingZipCode ||
                        (typeof order.shippingAddress === "object" ? order.shippingAddress?.postalCode : "")}
                    </p>
                  )}
                  {order.notes && (
                    <div className="mt-2 p-2.5 bg-ivory rounded-xl border border-slate-200 text-charcoal text-[11px]">
                      {tr("auto.92f24f16")} {order.notes}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="bg-surface rounded-2xl shadow-xs border border-slate-200/80 p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="font-heading text-base font-bold text-charcoal flex items-center gap-2">
                  <Truck className="w-5 h-5 text-charcoal" />
                  {tr("auto.d301c889")}
                </h2>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-ivory rounded-xl border border-slate-100">
                  <div>
                    <p className="text-[10px] text-warm-gray">{tr("auto.8b788aa9")}</p>
                    <p className="font-bold text-charcoal">
                      {SHIPPING_CARRIERS.find((c) => c.id === order.carrier)?.name ||
                        order.carrier ||
                        tr("auto.83b4b55a")}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-[10px] text-warm-gray mb-1">{tr("auto.b3295c5d")}</p>
                  {order.trackingNumber ? (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <div className="flex-1 bg-ivory px-3 py-2 rounded-xl font-mono text-xs font-bold text-charcoal border border-slate-200 dir-ltr text-right truncate">
                        {order.trackingNumber}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={handleCopyTrackingNumber}
                          className="btn-primary text-xs flex items-center justify-center gap-1.5 py-2 px-3"
                          title={tr("auto.53990db0")}
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{isCopied ? tr("auto.d57373cf") : tr("auto.46e6841e")}</span>
                        </button>

                        {getTrackingUrl(order.trackingNumber, order.carrier) && (
                          <a
                            href={getTrackingUrl(order.trackingNumber, order.carrier)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-secondary text-xs flex items-center justify-center gap-1 py-2 px-3"
                            title={tr("auto.fbea2178")}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>{tr("auto.3e648ed5")}</span>
                          </a>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="text-warm-gray italic bg-ivory p-2.5 rounded-xl border border-slate-100">
                      {tr("auto.62255f4d")}
                    </p>
                  )}
                </div>
              </div>

              {canUpdateShipping && (
                <form
                  onSubmit={handleSaveShippingInfo}
                  className="pt-3 border-t border-slate-100 space-y-3 print:hidden"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-charcoal flex items-center gap-1.5">
                      <Edit3 className="w-4 h-4 text-charcoal" />
                      <span>{tr("auto.361bb55d")}</span>
                    </p>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-warm-gray mb-1">{tr("auto.00604056")}</label>
                    <select
                      value={carrier}
                      onChange={(e) => setCarrier(e.target.value)}
                      className="w-full px-3 py-2 bg-ivory border border-slate-200 rounded-xl text-xs font-medium text-charcoal focus:outline-none focus:border-gold"
                    >
                      {SHIPPING_CARRIERS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-warm-gray mb-1">{tr("auto.30a228b8")}</label>
                    <input
                      type="text"
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      placeholder={tr("auto.92897827")}
                      className="w-full px-3 py-2 bg-ivory border border-slate-200 rounded-xl text-xs text-charcoal focus:outline-none focus:border-gold placeholder-slate-400 dir-ltr text-right"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isUpdatingShipping}
                    className="w-full btn-primary py-2 text-xs flex items-center justify-center gap-2"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isUpdatingShipping ? tr("auto.898769fc") : tr("auto.fe6c76cb")}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrderDetailPage;
