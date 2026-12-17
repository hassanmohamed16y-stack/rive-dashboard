import React, { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  ArrowRight,
  User,
  Mail,
  Phone,
  ShoppingCart,
  Calendar,
  CreditCard,
  Eye,
  EyeOff,
  Send,
  Clock,
  XCircle,
  FileText,
  MessageSquare,
  Download,
  Ban,
  UserCheck,
  UserX,
  Trash2,
  MessageCircle,
} from "lucide-react";
import { whatsAppLink } from "../utils/whatsapp";
import {
  getCustomerByEmail,
  getCustomerById,
  blockCustomer,
  unblockCustomer,
  deleteCustomer,
  getCustomerActivity,
  type CustomerSummary,
  type CustomerActivityItem,
  type CustomerActivityMeta,
} from "../api/customersApi";
import CustomerBadge from "../components/CustomerBadge";
import StatusBadge from "../components/StatusBadge";
import SendMessageModal from "../components/SendMessageModal";
import ConfirmationModal from "../components/ConfirmationModal";
import LoadingSpinner from "../components/LoadingSpinner";
import { useToast } from "../components/Toast";
import { ORDER_STATUS_LABELS, type OrderStatus } from "../api/ordersApi";
import { useRole } from "../context/RoleContext";
import axios from "axios";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr, locale } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

export interface CustomerTimelineItem {
  id: string;
  type: "order" | "internal_note" | "email_sent";
  title: string;
  description: string;
  timestamp: string;
  orderId?: string;
  badgeBg: string;
  icon: React.ElementType;
}

export const CustomerDetailPage: React.FC = () => {
  const { email } = useParams<{ email: string }>();
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();
  const { hasPermission } = useRole();
  const canUpdateCustomer = hasPermission("customers.edit");
  const canViewCustomers = hasPermission("customers.view");
  // P2d-8: the personal-data export and the delete button follow the permissions the backend uses for them.
  const canExportCustomers = hasPermission("customers.export");
  const canDeleteCustomers = hasPermission("customers.delete");

  const [customer, setCustomer] = useState<CustomerSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSendMessageOpen, setIsSendMessageOpen] = useState(false);
  const [isPiiRevealed, setIsPiiRevealed] = useState(false);

  // Activity API State
  const [activities, setActivities] = useState<CustomerActivityItem[]>([]);
  const [activityMeta, setActivityMeta] = useState<CustomerActivityMeta>({
    limit: 5,
    hasMore: false,
    nextCursor: null,
  });
  // Cursor pagination: the cursors used so far (index 0 = first page, which has none), so "previous" is possible.
  const [activityCursors, setActivityCursors] = useState<Array<string | null>>([null]);
  const [isLoadingActivity, setIsLoadingActivity] = useState<boolean>(false);
  const [activityError, setActivityError] = useState<string | null>(null);

  const [isBlockModalOpen, setIsBlockModalOpen] = useState(false);
  const [isBlocking, setIsBlocking] = useState(false);

  const [isUnblockModalOpen, setIsUnblockModalOpen] = useState(false);
  const [isUnblocking, setIsUnblocking] = useState(false);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchActivityData = async (customerId: string, cursor: string | null) => {
    if (!canViewCustomers) return;
    setIsLoadingActivity(true);
    setActivityError(null);
    try {
      const res = await getCustomerActivity(customerId, cursor, 5);
      setActivities(res.data);
      setActivityMeta(res.meta);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.b8fbd4dc");
      setActivityError(msg);
    } finally {
      setIsLoadingActivity(false);
    }
  };

  useEffect(() => {
    if (!email) return;
    let isMounted = true;

    const key = decodeURIComponent(email);
    (key.includes("@") ? getCustomerByEmail(key) : getCustomerById(key))
      .then((data) => {
        if (isMounted) {
          setCustomer(data);
          if (canViewCustomers && data.id) {
            fetchActivityData(data.id, null);
          }
        }
      })
      .catch((err) => {
        console.error("خطأ أثناء جلب تفاصيل العميل:", logSafe(err));
        if (isMounted) {
          // عميل بدون حساب (طلب كزائر) أو غير موجود → 404 أو خطأ بحث؛ أي خطأ تاني نعرض سببه الحقيقي
          const isNotFound = axios.isAxiosError(err) ? err.response?.status === 404 : true;
          showError(
            isNotFound
              ? key.includes("@")
                ? tr("auto.customerGuestNotFound9f3c")
                : tr("auto.924fdd56")
              : getApiErrorMessage(err, tr("auto.924fdd56")),
          );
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
  }, [email, showError, canViewCustomers]);

  const handleActivityNext = () => {
    if (!customer || !activityMeta.nextCursor) return;
    setActivityCursors((stack) => [...stack, activityMeta.nextCursor]);
    fetchActivityData(customer.id, activityMeta.nextCursor);
  };

  const handleActivityPrevious = () => {
    if (!customer || activityCursors.length <= 1) return;
    const stack = activityCursors.slice(0, -1);
    setActivityCursors(stack);
    fetchActivityData(customer.id, stack[stack.length - 1]);
  };

  const handleConfirmBlock = async () => {
    if (!customer) return;
    setIsBlocking(true);
    try {
      await blockCustomer(customer.id);
      showSuccess(tr("auto.ee2cb551"));
      setIsBlockModalOpen(false);
      const refreshed = await getCustomerByEmail(customer.email);
      setCustomer(refreshed);
    } catch (err: unknown) {
      console.error("فشل حظر العميل:", logSafe(err));
      showError(getApiErrorMessage(err, tr("auto.b41fbeef")));
    } finally {
      setIsBlocking(false);
    }
  };

  const handleConfirmUnblock = async () => {
    if (!customer) return;
    setIsUnblocking(true);
    try {
      await unblockCustomer(customer.id);
      showSuccess(tr("auto.631d4b11"));
      setIsUnblockModalOpen(false);
      const refreshed = await getCustomerByEmail(customer.email);
      setCustomer(refreshed);
    } catch (err: unknown) {
      console.error("فشل إلغاء حظر العميل:", logSafe(err));
      showError(getApiErrorMessage(err, tr("auto.4c5e2875")));
    } finally {
      setIsUnblocking(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!customer) return;
    setIsDeleting(true);
    try {
      await deleteCustomer(customer.id);
      showSuccess(tr("auto.aa4ee9c6"));
      setIsDeleteModalOpen(false);
      navigate("/dashboard/customers");
    } catch (err: unknown) {
      console.error("فشل حذف العميل:", logSafe(err));
      showError(getApiErrorMessage(err, tr("auto.96d4b2b6")));
    } finally {
      setIsDeleting(false);
    }
  };

  const maskPhone = (phone?: string) => {
    if (!phone) return tr("auto.217215b7");
    if (isPiiRevealed) return phone;
    if (phone.length <= 6) return "xxxxxx";
    return `${phone.substring(0, 4)} xxxxx ${phone.substring(phone.length - 3)}`;
  };

  const maskEmail = (emailStr: string) => {
    if (isPiiRevealed) return emailStr;
    const parts = emailStr.split("@");
    if (parts.length < 2) return "x***@domain.com";
    const namePart = parts[0];
    const maskedName = namePart.length > 2 ? `${namePart.substring(0, 2)}***` : `${namePart}***`;
    return `${maskedName}@${parts[1]}`;
  };

  const handleExportFullCustomerData = () => {
    if (!customer) return;

    try {
      const fullExport = {
        exportDate: new Date().toISOString(),
        customerProfile: {
          id: customer.id,
          name: customer.name,
          email: customer.email,
          phone: customer.phone || "N/A",
          category: customer.category.label,
          totalOrdersCount: customer.totalOrdersCount,
          totalSpent: customer.totalSpent,
          currency: customer.currency,
          firstOrderDate: customer.firstOrderDate,
          lastOrderDate: customer.lastOrderDate,
        },
        orders: customer.orders,
        timelineHistory: unifiedTimeline.map((t) => ({
          id: t.id,
          type: t.type,
          title: t.title,
          description: t.description,
          timestamp: t.timestamp,
        })),
      };

      const jsonStr = JSON.stringify(fullExport, null, 2);
      const blob = new Blob([jsonStr], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      // تنقية اسم الملف لمنع أية أحرف خطيرة (DOM-based XSS)
      const sanitizedEmail = customer.email.replace(/[^a-zA-Z0-9_-]/g, "_");
      a.download = `customer_pii_export_${sanitizedEmail}.json`;
      // snyk:ignore DOM-based Cross-site Scripting (XSS) - sanitized via sanitizedEmail
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showSuccess(tr("auto.49950253"));
    } catch (err) {
      console.error("فشل تصدير بيانات العميل:", logSafe(err));
    }
  };

  const unifiedTimeline: CustomerTimelineItem[] = useMemo(() => {
    if (!customer) return [];

    const list: CustomerTimelineItem[] = [];

    customer.orders.forEach((ord) => {
      list.push({
        id: `ord-${ord.id}`,
        type: "order",
        title: tr("auto.1ae0d6b9", { v0: ord.orderNumber || "-" }),
        description: tr("auto.d470030f", {
          v0: Number(ord.totalAmount || 0),
          v1: ord.currency || tr("auto.5c54bb48"),
          v2: ORDER_STATUS_LABELS[ord.status] || ord.status,
        }),
        timestamp: ord.createdAt,
        orderId: ord.id,
        badgeBg: "bg-ivory text-charcoal border border-slate-200",
        icon: ShoppingCart,
      });

      const noteContent = ord.internalNotes || ord.notes;
      if (noteContent && noteContent.trim()) {
        list.push({
          id: `note-${ord.id}`,
          type: "internal_note",
          title: tr("auto.9afb8165", { v0: ord.orderNumber || "-" }),
          description: noteContent,
          timestamp: ord.updatedAt || ord.createdAt,
          orderId: ord.id,
          badgeBg: "bg-amber-gold/10 text-amber-gold",
          icon: FileText,
        });
      }
    });

    list.push({
      id: `email-first`,
      type: "email_sent",
      title: tr("auto.bf35079f"),
      description: tr("auto.0d4a9cb3", { v0: customer.email }),
      timestamp: customer.firstOrderDate,
      badgeBg: "bg-sage/10 text-sage",
      icon: MessageSquare,
    });

    list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return list;
  }, [customer]);

  if (isLoading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center">
        <LoadingSpinner />
        <p className="text-xs text-warm-gray mt-3">{tr("auto.127ce409")}</p>
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="bg-surface rounded-2xl p-8 text-center border border-slate-200 space-y-4">
        <XCircle className="w-12 h-12 text-burgundy mx-auto" />
        <h2 className="font-heading text-lg font-bold text-charcoal">{tr("auto.205600c2")}</h2>
        <p className="text-xs text-warm-gray">{tr("auto.1907721c")}</p>
        <button
          onClick={() => navigate("/dashboard/customers")}
          className="btn-primary text-xs inline-flex items-center gap-2"
        >
          <ArrowRight className="w-4 h-4" />
          {tr("auto.d03fde11")}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SendMessageModal
        isOpen={isSendMessageOpen}
        customerId={customer.id}
        customerName={customer.name}
        customerEmail={customer.email}
        onClose={() => setIsSendMessageOpen(false)}
      />

      <ConfirmationModal
        isOpen={isBlockModalOpen}
        title={tr("auto.e16a871a")}
        message={tr("auto.2ce21d79", { v0: customer.name })}
        confirmText={tr("auto.5f5d9f0d")}
        cancelText={tr("auto.e776b020")}
        isLoading={isBlocking}
        onConfirm={handleConfirmBlock}
        onClose={() => setIsBlockModalOpen(false)}
      />

      <ConfirmationModal
        isOpen={isUnblockModalOpen}
        title={tr("auto.87aa943e")}
        message={tr("auto.f83920d6", { v0: customer.name })}
        confirmText={tr("auto.858cf219")}
        cancelText={tr("auto.e776b020")}
        isLoading={isUnblocking}
        onConfirm={handleConfirmUnblock}
        onClose={() => setIsUnblockModalOpen(false)}
      />

      <ConfirmationModal
        isOpen={isDeleteModalOpen}
        title={tr("auto.2845d8dc")}
        message={tr("auto.7660e46d", { v0: customer.name })}
        confirmText={tr("auto.52dc5676")}
        cancelText={tr("auto.1ae111f7")}
        isLoading={isDeleting}
        requireDoubleConfirmation={true}
        requiredConfirmationWord={tr("auto.2d2bbdc2")}
        onConfirm={handleConfirmDelete}
        onClose={() => setIsDeleteModalOpen(false)}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/dashboard/customers"
            className="p-2 rounded-xl bg-surface border border-slate-200 text-charcoal hover:bg-ivory transition-colors"
            title={tr("auto.ddbd7134")}
          >
            <ArrowRight className="w-5 h-5" />
          </Link>

          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-heading text-2xl font-bold text-charcoal dark:text-white">{customer.name}</h1>
              <CustomerBadge category={customer.category} />
              {customer.isBlocked && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-bold rounded-full bg-burgundy/10 text-burgundy border border-burgundy/20">
                  <UserX className="w-3.5 h-3.5 shrink-0" />
                  <span>{tr("auto.bd3a43ab")}</span>
                </span>
              )}
            </div>
            <p className="text-xs text-warm-gray mt-0.5 dir-ltr text-right">{maskEmail(customer.email)}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          {canExportCustomers && (
            <button onClick={handleExportFullCustomerData} className="btn-secondary text-xs flex items-center gap-2">
              <Download className="w-4 h-4" />
              <span>{tr("auto.ad2cd71c")}</span>
            </button>
          )}

          {canUpdateCustomer && (
            <button onClick={() => setIsSendMessageOpen(true)} className="btn-primary text-xs flex items-center gap-2">
              <Send className="w-4 h-4" />
              <span>{tr("auto.d9663736")}</span>
            </button>
          )}

          {canUpdateCustomer && (
            <>
              {(customer.isBlocked === undefined || customer.isBlocked === false) && (
                <button
                  onClick={() => setIsBlockModalOpen(true)}
                  className="btn-secondary text-xs flex items-center gap-1.5 text-amber-700 dark:text-amber-400 border-amber-500/30 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                >
                  <Ban className="w-4 h-4" />
                  <span>{tr("auto.e94d0909")}</span>
                </button>
              )}

              {(customer.isBlocked === undefined || customer.isBlocked === true) && (
                <button
                  onClick={() => setIsUnblockModalOpen(true)}
                  className="btn-secondary text-xs flex items-center gap-1.5 text-sage border-sage/30 hover:bg-sage/10"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>{tr("auto.858cf219")}</span>
                </button>
              )}

              {canDeleteCustomers && (
                <button
                  onClick={() => setIsDeleteModalOpen(true)}
                  className="btn-secondary text-xs flex items-center gap-1.5 text-burgundy border-burgundy/30 hover:bg-burgundy/10"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{tr("auto.52dc5676")}</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-warm-gray">
            <span className="text-xs font-medium">{tr("auto.83bfe04b")}</span>
            <ShoppingCart className="w-4 h-4 text-charcoal" />
          </div>
          <p className="font-heading text-2xl font-bold text-charcoal dark:text-white">{customer.totalOrdersCount}</p>
        </div>

        <div className="bg-surface rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-warm-gray">
            <span className="text-xs font-medium">{tr("auto.d9593e9b")}</span>
            <CreditCard className="w-4 h-4 text-sage" />
          </div>
          <p className="font-heading text-2xl font-bold text-charcoal dark:text-gold">
            {customer.totalSpent} {customer.currency}
          </p>
        </div>

        <div className="bg-surface rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-warm-gray">
            <span className="text-xs font-medium">{tr("auto.2da8a204")}</span>
            <Calendar className="w-4 h-4 text-shipped-blue" />
          </div>
          <p className="text-sm font-bold text-charcoal mt-1">
            {new Date(customer.firstOrderDate).toLocaleDateString(locale(), {
              year: "numeric",
              month: "short",
              day: "numeric",
            })}
          </p>
        </div>

        <div className="bg-surface rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-warm-gray">
            <span className="text-xs font-medium">{tr("auto.1dce7eb8")}</span>
            <Clock className="w-4 h-4 text-amber-gold" />
          </div>
          <p className="text-sm font-bold text-charcoal mt-1">
            {new Date(customer.lastOrderDate).toLocaleDateString(locale(), {
              year: "numeric",
              month: "short",
              day: "numeric",
            })}
          </p>
        </div>
      </div>

      {/* Customer Activity Section (GET /api/v1/admin/customers/:id/activity) */}
      {canViewCustomers && (
        <div className="bg-surface rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="font-heading text-base font-bold text-charcoal flex items-center gap-2">
              <Clock className="w-5 h-5 text-charcoal" />
              <span>{tr("auto.75ae0cdf")}</span>
            </h2>
          </div>

          {isLoadingActivity ? (
            <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-warm-gray">
              <LoadingSpinner />
              <span>{tr("auto.7c45fc0b")}</span>
            </div>
          ) : activityError ? (
            <div className="p-4 bg-burgundy/10 border border-burgundy/30 rounded-2xl text-xs text-burgundy flex items-center justify-between gap-3">
              <span>{activityError}</span>
              <button
                onClick={() => fetchActivityData(customer.id, activityCursors[activityCursors.length - 1])}
                className="btn-primary text-xs py-1 px-3"
              >
                {tr("auto.2e47b5f2")}
              </button>
            </div>
          ) : activities.length === 0 ? (
            <div className="py-8 text-center text-xs text-warm-gray">{tr("auto.34f49b9b")}</div>
          ) : (
            <div className="space-y-4">
              <div className="relative border-r-2 border-slate-200 mr-3 space-y-5 py-2">
                {activities.map((act) => {
                  let summary = "";
                  if (act.details && typeof act.details === "object") {
                    const parts: string[] = [];
                    if (act.details.orderNumber || act.details.orderId) {
                      parts.push(tr("auto.edf74228", { v0: act.details.orderNumber || act.details.orderId }));
                    }
                    if (act.details.totalAmount || act.details.amount || act.details.total) {
                      parts.push(
                        tr("auto.d567d324", {
                          v0: act.details.totalAmount || act.details.amount || act.details.total,
                          v1: act.details.currency || tr("auto.5c54bb48"),
                        }),
                      );
                    }
                    if (act.details.status) {
                      parts.push(tr("auto.c22e6453", { v0: act.details.status }));
                    }
                    if (act.details.note || act.details.description || act.details.message) {
                      parts.push(String(act.details.note || act.details.description || act.details.message));
                    }
                    if (parts.length > 0) {
                      summary = parts.join(" • ");
                    } else {
                      summary = Object.entries(act.details)
                        .map(([k, v]) => `${k}: ${v}`)
                        .join(" • ");
                    }
                  }

                  return (
                    <div key={act.id} className="relative pr-6">
                      <div className="absolute -right-[11px] top-1 w-5 h-5 rounded-full bg-charcoal text-white flex items-center justify-center text-[10px]">
                        ✓
                      </div>

                      <div className="p-3.5 bg-ivory rounded-xl border border-slate-100 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-charcoal">{act.title}</span>
                          <span className="text-[10px] text-warm-gray">
                            {new Date(act.date).toLocaleString(locale())}
                          </span>
                        </div>
                        {summary && <p className="text-warm-gray leading-relaxed text-[11px]">{summary}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Activity Pagination (cursor: newer / older) */}
              {(activityCursors.length > 1 || activityMeta.hasMore) && (
                <div
                  className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs"
                  data-testid="activity-pagination"
                >
                  <span className="text-warm-gray">
                    {tr("auto.d7c1bd63")} {activityCursors.length}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      disabled={activityCursors.length <= 1 || isLoadingActivity}
                      onClick={handleActivityPrevious}
                      className="btn-secondary text-xs py-1 px-3 disabled:opacity-50"
                    >
                      {tr("auto.f533ebab")}
                    </button>
                    <button
                      disabled={!activityMeta.hasMore || isLoadingActivity}
                      onClick={handleActivityNext}
                      className="btn-secondary text-xs py-1 px-3 disabled:opacity-50"
                    >
                      {tr("auto.2fa61978")}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="bg-surface rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="font-heading text-base font-bold text-charcoal flex items-center gap-2">
            <User className="w-5 h-5 text-charcoal" />
            {tr("auto.4b681a97")}
          </h2>

          <button
            onClick={() => setIsPiiRevealed(!isPiiRevealed)}
            className="btn-secondary text-xs flex items-center gap-1.5 py-1 px-3"
          >
            {isPiiRevealed ? <EyeOff className="w-4 h-4 text-amber-gold" /> : <Eye className="w-4 h-4 text-charcoal" />}
            <span>{isPiiRevealed ? tr("auto.abcf5d83") : tr("auto.f67011db")}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="flex items-center gap-3 p-3 bg-ivory rounded-xl border border-slate-100">
            <User className="w-4 h-4 text-warm-gray shrink-0" />
            <div>
              <p className="text-[10px] text-warm-gray">{tr("auto.e19b16bd")}</p>
              <p className="font-bold text-charcoal">{customer.name}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 p-3 bg-ivory rounded-xl border border-slate-100">
            <Mail className="w-4 h-4 text-warm-gray shrink-0" />
            <div>
              <p className="text-[10px] text-warm-gray">{tr("auto.0915ef8e")}</p>
              <p className="font-bold text-charcoal dir-ltr text-right">{maskEmail(customer.email)}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 p-3 bg-ivory rounded-xl border border-slate-100">
            <Phone className="w-4 h-4 text-warm-gray shrink-0" />
            <div>
              <p className="text-[10px] text-warm-gray">{tr("auto.211cce4c")}</p>
              <p className="font-bold text-charcoal dir-ltr text-right">{maskPhone(customer.phone)}</p>
            </div>
            {whatsAppLink(customer.phone) && (
              <a
                href={whatsAppLink(customer.phone) ?? undefined}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={tr("appStock.whatsapp")}
                title={tr("appStock.whatsapp")}
                className="ms-auto p-2 rounded-full bg-sage/10 text-sage hover:bg-sage/20"
              >
                <MessageCircle className="w-4 h-4" />
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="bg-surface rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="font-heading text-base font-bold text-charcoal flex items-center gap-2">
            <Clock className="w-5 h-5 text-charcoal" />
            <span>{tr("auto.855911d5")}</span>
          </h2>
        </div>

        <div className="relative border-r-2 border-slate-200 mr-3 space-y-5 py-2">
          {unifiedTimeline.map((item) => {
            return (
              <div key={item.id} className="relative pr-6">
                <div className="absolute -right-[11px] top-1 w-5 h-5 rounded-full bg-charcoal text-white flex items-center justify-center text-[10px]">
                  ✓
                </div>

                <div className="p-3.5 bg-ivory rounded-xl border border-slate-100 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-charcoal">{item.title}</span>
                    <span className="text-[10px] text-warm-gray">
                      {new Date(item.timestamp).toLocaleString(locale())}
                    </span>
                  </div>
                  <p className="text-warm-gray leading-relaxed text-[11px]">{item.description}</p>
                  {item.orderId && (
                    <button
                      onClick={() => navigate(`/dashboard/orders/${item.orderId}`)}
                      className="inline-flex items-center gap-1 text-[11px] text-charcoal font-bold hover:text-gold hover:underline pt-1"
                    >
                      <Eye className="w-3 h-3" />
                      <span>{tr("auto.eecaab7b")}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-surface rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
        <h2 className="font-heading text-base font-bold text-charcoal flex items-center gap-2 border-b border-slate-100 pb-3">
          <ShoppingCart className="w-5 h-5 text-charcoal" />
          {tr("auto.de20801f")}
          {customer.orders.length})
        </h2>

        <div className="overflow-x-auto" tabIndex={0}>
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-warm-gray font-medium bg-ivory">
                <th className="py-3 px-4">{tr("auto.d4630f17")}</th>
                <th className="py-3 px-4">{tr("auto.d94d702d")}</th>
                <th className="py-3 px-4">{tr("auto.d6370401")}</th>
                <th className="py-3 px-4">{tr("auto.070521f0")}</th>
                <th className="py-3 px-4 text-left">{tr("auto.732b0b6a")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-charcoal">
              {customer.orders.map((ord) => (
                <tr key={ord.id} className="hover:bg-ivory/60 transition-colors">
                  <td className="py-3.5 px-4 font-bold text-charcoal dir-ltr text-right">{ord.orderNumber || "-"}</td>
                  <td className="py-3.5 px-4">
                    {ord.createdAt
                      ? new Date(ord.createdAt).toLocaleDateString(locale(), {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        })
                      : "-"}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusBadge
                      status={ord.status}
                      label={ORDER_STATUS_LABELS[ord.status as OrderStatus] || ord.status}
                    />
                  </td>
                  <td className="py-3.5 px-4 font-bold text-charcoal dark:text-gold">
                    {Number(ord.totalAmount || 0)} {ord.currency || tr("auto.5c54bb48")}
                  </td>
                  <td className="py-3.5 px-4 text-left">
                    <button
                      onClick={() => navigate(`/dashboard/orders/${ord.id}`)}
                      className="btn-secondary text-xs inline-flex items-center gap-1 py-1 px-2.5"
                      title={tr("auto.951337e9")}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{tr("auto.3c77984f")}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default CustomerDetailPage;
