import React, { useState, useEffect, useCallback, useRef } from "react";
import axios from "axios";
import {
  MessageSquare,
  RefreshCw,
  AlertTriangle,
  Send,
  User,
  ChevronRight,
  ChevronLeft,
  Clock,
  Lock,
  Globe,
  Phone,
  CheckCheck,
  AlertCircle,
  MessageCircle,
} from "lucide-react";
import {
  getConversations,
  getConversationMessages,
  sendConversationMessage,
  type MetaConversation,
  type MetaMessage,
} from "../api/conversationsApi";
import {
  getWhatsAppConversations,
  getWhatsAppConversationMessages,
  sendWhatsAppConversationMessage,
  type WhatsAppConversation,
  type WhatsAppMessage,
} from "../api/whatsappConversationsApi";
import LoadingSpinner from "../components/LoadingSpinner";
import { useToast } from "../components/Toast";
import { useRole } from "../context/RoleContext";
import { formatDateDisplay, formatTextDisplay } from "../utils/userUtils";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr } from "../i18n/tr";
import SafeRemoteImage from "../components/SafeRemoteImage";
import { logSafe } from "../utils/logSafe";

export const ConversationsPage: React.FC = () => {
  const { showSuccess, showError } = useToast();
  const { hasPermission } = useRole();
  const canReply = hasPermission("conversations.reply");

  // Channel switcher state: 'meta' (FB/IG) or 'whatsapp'
  const [activeChannel, setActiveChannel] = useState<"meta" | "whatsapp">("meta");

  // Meta Conversations State
  const [metaConversations, setMetaConversations] = useState<MetaConversation[]>([]);
  const [metaPage, setMetaPage] = useState<number>(1);
  const [metaTotalPages, setMetaTotalPages] = useState<number>(1);
  const [isLoadingMetaConvs, setIsLoadingMetaConvs] = useState<boolean>(true);
  const [metaConvsError, setMetaConvsError] = useState<string | null>(null);

  const [selectedMetaConv, setSelectedMetaConv] = useState<MetaConversation | null>(null);
  const [metaMessages, setMetaMessages] = useState<MetaMessage[]>([]);
  const [isLoadingMetaMessages, setIsLoadingMetaMessages] = useState<boolean>(false);
  const [metaMessagesError, setMetaMessagesError] = useState<string | null>(null);

  // WhatsApp Conversations State
  const [waConversations, setWaConversations] = useState<WhatsAppConversation[]>([]);
  const [waPage, setWaPage] = useState<number>(1);
  const [waTotalPages, setWaTotalPages] = useState<number>(1);
  // Keyset pagination: waCursors.current[n] is the cursor that opens page n + 1 (page 1 has none).
  const waCursors = useRef<Array<string | null>>([null]);
  const [isLoadingWaConvs, setIsLoadingWaConvs] = useState<boolean>(true);
  const [waConvsError, setWaConvsError] = useState<string | null>(null);

  const [selectedWaConv, setSelectedWaConv] = useState<WhatsAppConversation | null>(null);
  const [waMessages, setWaMessages] = useState<WhatsAppMessage[]>([]);
  const [waConvDetails, setWaConvDetails] = useState<{
    conversationKey: string;
    phone: string;
    windowOpen: boolean;
    windowExpiresAt: string | null;
    customerName: string | null;
  } | null>(null);
  const [isLoadingWaMessages, setIsLoadingWaMessages] = useState<boolean>(false);
  const [waMessagesError, setWaMessagesError] = useState<string | null>(null);

  // Shared Reply State
  const [replyText, setReplyText] = useState<string>("");
  const [isSending, setIsSending] = useState<boolean>(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const [now, setNow] = useState<number>(() => Date.now());

  const messagesEndRef = useRef<React.ElementRef<"div"> | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // --- Meta Fetching ---
  const fetchMetaConversations = useCallback(
    async (page = 1) => {
      setIsLoadingMetaConvs(true);
      setMetaConvsError(null);
      try {
        const res = await getConversations(page, 10);
        const list = res.conversations || [];
        setMetaConversations(list);
        setMetaTotalPages(res.totalPages || 1);
        setMetaPage(res.page || page);

        if (list.length > 0) {
          setSelectedMetaConv(list[0]);
        } else {
          setSelectedMetaConv(null);
        }
      } catch (err: unknown) {
        console.error("خطأ جلب محادثات Meta:", logSafe(err));
        const msg = err instanceof Error ? err.message : tr("auto.52e34c24");
        setMetaConvsError(msg);
        showError(msg);
      } finally {
        setIsLoadingMetaConvs(false);
      }
    },
    [showError],
  );

  const fetchMetaMessagesList = useCallback(async (convId: string) => {
    setIsLoadingMetaMessages(true);
    setMetaMessagesError(null);
    try {
      const msgs = await getConversationMessages(convId);
      setMetaMessages(msgs || []);
    } catch (err: unknown) {
      console.error(`خطأ جلب رسائل Meta للمحادثة ${convId}:`, logSafe(err));
      const msg = err instanceof Error ? err.message : tr("auto.755bb221");
      setMetaMessagesError(msg);
    } finally {
      setIsLoadingMetaMessages(false);
    }
  }, []);

  // --- WhatsApp Fetching ---
  const fetchWhatsAppConversations = useCallback(
    async (page = 1) => {
      setIsLoadingWaConvs(true);
      setWaConvsError(null);
      try {
        const res = await getWhatsAppConversations(waCursors.current[page - 1] ?? null, 10);
        const list = res.data || [];
        setWaConversations(list);
        waCursors.current[page] = res.meta.nextCursor;
        setWaTotalPages(res.meta.hasMore ? page + 1 : page);
        setWaPage(page);

        if (list.length > 0) {
          setSelectedWaConv(list[0]);
        } else {
          setSelectedWaConv(null);
        }
      } catch (err: unknown) {
        console.error("خطأ جلب محادثات WhatsApp:", logSafe(err));
        const msg = err instanceof Error ? err.message : tr("auto.1b42cf71");
        setWaConvsError(msg);
        showError(msg);
      } finally {
        setIsLoadingWaConvs(false);
      }
    },
    [showError],
  );

  const fetchWhatsAppMessagesList = useCallback(async (convKey: string) => {
    setIsLoadingWaMessages(true);
    setWaMessagesError(null);
    try {
      const res = await getWhatsAppConversationMessages(convKey, null, 50);
      setWaConvDetails(res.conversation || null);
      setWaMessages(res.messages?.data || []);
    } catch (err: unknown) {
      console.error(`خطأ جلب رسائل WhatsApp للمحادثة:`, logSafe(err));
      const msg = err instanceof Error ? err.message : tr("auto.4f5c9ca8");
      setWaMessagesError(msg);
    } finally {
      setIsLoadingWaMessages(false);
    }
  }, []);

  // Channel switch handler
  const handleChannelSwitch = (channel: "meta" | "whatsapp") => {
    setActiveChannel(channel);
    setReplyText("");
    setSendError(null);
  };

  // Channel load trigger
  useEffect(() => {
    if (activeChannel === "meta") {
      fetchMetaConversations(metaPage);
    } else {
      fetchWhatsAppConversations(waPage);
    }
  }, [activeChannel, metaPage, waPage, fetchMetaConversations, fetchWhatsAppConversations]);

  useEffect(() => {
    if (activeChannel === "meta" && selectedMetaConv?.id) {
      setReplyText("");
      setSendError(null);
      fetchMetaMessagesList(selectedMetaConv.id);
    }
  }, [activeChannel, selectedMetaConv?.id, fetchMetaMessagesList]);

  useEffect(() => {
    if (activeChannel === "whatsapp" && selectedWaConv?.conversationKey) {
      setReplyText("");
      setSendError(null);
      fetchWhatsAppMessagesList(selectedWaConv.conversationKey);
    }
  }, [activeChannel, selectedWaConv?.conversationKey, fetchWhatsAppMessagesList]);

  useEffect(() => {
    setNow(Date.now());
    const count = activeChannel === "meta" ? metaMessages.length : waMessages.length;
    if (count > 0) {
      scrollToBottom();
    }
  }, [activeChannel, metaMessages, waMessages]);

  // --- Meta Window & Send Handling ---
  const isMetaCustomerMessage = (msg: MetaMessage) => {
    return (
      msg.sender === "CUSTOMER" ||
      msg.isCustomer ||
      msg.from === "customer" ||
      (msg.senderId && msg.senderId !== "page")
    );
  };

  const metaCustomerMsgs = metaMessages.filter(isMetaCustomerMessage);
  let newestMetaCustomerTime: number | null = null;
  for (const m of metaCustomerMsgs) {
    if (m.createdAt) {
      const t = new Date(m.createdAt).getTime();
      if (!isNaN(t) && (newestMetaCustomerTime === null || t > newestMetaCustomerTime)) {
        newestMetaCustomerTime = t;
      }
    }
  }

  const metaData = (metaMessages as { meta?: { totalPages?: number; hasMore?: boolean; total?: number } })?.meta;
  const hasMoreMetaPages = Boolean(
    metaData &&
    ((metaData.totalPages && metaData.totalPages > 1) ||
      metaData.hasMore ||
      (metaData.total && metaData.total > metaMessages.length)),
  );

  let isMetaWindowExpired = false;
  let metaWindowNotice: string | null = null;

  if (newestMetaCustomerTime !== null) {
    const ageMs = now - newestMetaCustomerTime;
    const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
    const TWENTY_TWO_HOURS = 22 * 60 * 60 * 1000;

    if (ageMs > TWENTY_FOUR_HOURS) {
      isMetaWindowExpired = true;
      metaWindowNotice = tr("auto.994639bc");
    } else if (ageMs >= TWENTY_TWO_HOURS) {
      metaWindowNotice = tr("auto.74f86791");
    }
  } else if (!hasMoreMetaPages && metaMessages.length > 0) {
    isMetaWindowExpired = true;
    metaWindowNotice = tr("auto.994639bc");
  }

  const platform = (selectedMetaConv?.platform || "facebook").toLowerCase();
  const isSupportedMetaPlatform =
    platform.includes("facebook") || platform.includes("insta") || platform.includes("meta");

  // --- WhatsApp Window Handling ---
  const currentWaWindowOpen = waConvDetails?.windowOpen ?? selectedWaConv?.windowOpen ?? true;
  const currentWaWindowExpiresAt = waConvDetails?.windowExpiresAt ?? selectedWaConv?.windowExpiresAt ?? null;

  let isWaWindowExpired = !currentWaWindowOpen;
  let waWindowNotice: string | null = null;

  if (isWaWindowExpired) {
    waWindowNotice = tr("auto.9b6a686f");
  } else if (currentWaWindowExpiresAt) {
    const expiresMs = new Date(currentWaWindowExpiresAt).getTime();
    if (!isNaN(expiresMs)) {
      const remainingMs = expiresMs - now;
      const TWO_HOURS = 2 * 60 * 60 * 1000;
      if (remainingMs <= 0) {
        isWaWindowExpired = true;
        waWindowNotice = tr("auto.9b6a686f");
      } else if (remainingMs < TWO_HOURS) {
        waWindowNotice = tr("auto.d1a828da");
      }
    }
  }

  // --- Send Validation ---
  const trimmedText = replyText.trim();
  const isTextValid = trimmedText.length >= 1 && replyText.length <= 1000;

  const isWindowExpired = activeChannel === "meta" ? isMetaWindowExpired : isWaWindowExpired;
  const canSubmit =
    isTextValid &&
    !isSending &&
    !isWindowExpired &&
    canReply &&
    (activeChannel === "whatsapp" || isSupportedMetaPlatform);

  // --- Send Handler ---
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canSubmit) return;

    if (activeChannel === "meta") {
      if (!selectedMetaConv?.id) return;
      setIsSending(true);
      setSendError(null);

      try {
        await sendConversationMessage(selectedMetaConv.id, trimmedText);
        setReplyText("");
        showSuccess(tr("auto.adeea2b4"));
        await fetchMetaMessagesList(selectedMetaConv.id);
      } catch (err: unknown) {
        console.error("خطأ إرسال رسالة Meta:", logSafe(err));
        let errorMessage: string;

        if (axios.isAxiosError(err)) {
          const status = err.response?.status;
          const data = err.response?.data;

          if (status === 400) {
            if (data) {
              if (typeof data.message === "string" && data.message.trim()) {
                errorMessage = data.message.trim();
              } else if (Array.isArray(data.message) && data.message.length > 0) {
                errorMessage = data.message
                  .map((m: unknown) => (typeof m === "string" ? m : JSON.stringify(m)))
                  .join(", ");
              } else if (typeof data.error === "string" && data.error.trim()) {
                errorMessage = data.error.trim();
              } else {
                errorMessage = tr("auto.c78e95e7");
              }
            } else {
              errorMessage = tr("auto.c78e95e7");
            }
          } else if (status === 429) {
            errorMessage = tr("auto.362fef68");
          } else if (status === 502) {
            errorMessage = tr("auto.46abde76");
          } else if (status === 503) {
            errorMessage = tr("auto.46cae0e2");
          } else {
            errorMessage = getApiErrorMessage(err, tr("auto.3aff9965"));
          }
        } else {
          errorMessage = getApiErrorMessage(err, tr("auto.3aff9965"));
        }

        setSendError(errorMessage);
        showError(errorMessage);
      } finally {
        setIsSending(false);
      }
    } else {
      // WhatsApp Channel
      if (!selectedWaConv?.conversationKey) return;
      setIsSending(true);
      setSendError(null);

      try {
        await sendWhatsAppConversationMessage(selectedWaConv.conversationKey, trimmedText);
        setReplyText("");
        showSuccess(tr("auto.adeea2b4"));
        await fetchWhatsAppMessagesList(selectedWaConv.conversationKey);
        fetchWhatsAppConversations(waPage);
      } catch (err: unknown) {
        console.error("خطأ إرسال رسالة WhatsApp:", logSafe(err));
        let errorMessage: string;

        if (axios.isAxiosError(err)) {
          const status = err.response?.status;
          const data = err.response?.data;

          if (status === 400) {
            if (data) {
              if (typeof data.message === "string" && data.message.trim()) {
                errorMessage = data.message.trim();
              } else if (Array.isArray(data.message) && data.message.length > 0) {
                errorMessage = data.message
                  .map((m: unknown) => (typeof m === "string" ? m : JSON.stringify(m)))
                  .join(", ");
              } else if (typeof data.error === "string" && data.error.trim()) {
                errorMessage = data.error.trim();
              } else {
                errorMessage = tr("auto.14e5735b");
              }
            } else {
              errorMessage = tr("auto.14e5735b");
            }
          } else if (status === 429) {
            errorMessage = tr("auto.8c34fd30");
          } else if (status === 502) {
            errorMessage = tr("auto.948117d5");
          } else if (status === 503) {
            errorMessage = tr("auto.cd57396a");
          } else {
            errorMessage = getApiErrorMessage(err, tr("auto.023cf24d"));
          }
        } else {
          errorMessage = getApiErrorMessage(err, tr("auto.023cf24d"));
        }

        setSendError(errorMessage);
        showError(errorMessage);
      } finally {
        setIsSending(false);
      }
    }
  };

  // Helper for rendering WhatsApp message status badges
  const renderWaStatus = (status: string) => {
    const s = (status || "").toUpperCase();
    if (s === "FAILED") {
      return (
        <span className="flex items-center gap-1 text-rose-200 bg-rose-900/60 px-1.5 py-0.5 rounded text-[9px] font-bold">
          <AlertCircle className="w-3 h-3 text-rose-300" />
          <span>{tr("auto.ee5aea07")}</span>
        </span>
      );
    }
    if (s === "READ") {
      return (
        <span className="flex items-center gap-0.5 text-blue-200 text-[10px]" title={tr("auto.44b7436a")}>
          <CheckCheck className="w-3 h-3 text-blue-300" />
        </span>
      );
    }
    if (s === "DELIVERED") {
      return (
        <span className="flex items-center gap-0.5 text-slate-200 text-[10px]" title={tr("auto.ea16c0e6")}>
          <CheckCheck className="w-3 h-3 text-slate-300" />
        </span>
      );
    }
    if (s === "SENT") {
      return (
        <span className="flex items-center gap-0.5 text-slate-200 text-[10px]" title={tr("auto.471f24ef")}>
          <CheckCheck className="w-3 h-3 opacity-60" />
        </span>
      );
    }
    return null;
  };

  // Reverse WhatsApp messages array for chronological display (oldest top, newest bottom)
  const sortedWaMessages = [...waMessages].reverse();

  return (
    <div className="space-y-6 pb-10">
      {/* Header & Channel Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-charcoal dark:text-white flex items-center gap-2">
            <MessageSquare className="w-7 h-7 text-[#C9A27E]" />
            {tr("auto.b7776fb6")}
          </h1>
          <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">{tr("auto.376e047f")}</p>
        </div>

        {/* Channel Switcher Tabs */}
        <div className="flex items-center gap-2 bg-surface dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-1.5 rounded-2xl shadow-xs">
          <button
            onClick={() => handleChannelSwitch("meta")}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeChannel === "meta"
                ? "bg-[#7A5A36] text-white shadow-xs"
                : "text-charcoal dark:text-slate-300 hover:bg-ivory dark:hover:bg-slate-800"
            }`}
          >
            <Globe className="w-4 h-4" />
            <span>Facebook & Instagram</span>
          </button>

          <button
            onClick={() => handleChannelSwitch("whatsapp")}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeChannel === "whatsapp"
                ? "bg-emerald-600 text-white shadow-xs"
                : "text-charcoal dark:text-slate-300 hover:bg-ivory dark:hover:bg-slate-800"
            }`}
          >
            <MessageCircle className="w-4 h-4" />
            <span>WhatsApp</span>
          </button>

          <button
            onClick={() =>
              activeChannel === "meta" ? fetchMetaConversations(metaPage) : fetchWhatsAppConversations(waPage)
            }
            className="p-1.5 text-charcoal dark:text-slate-200 hover:bg-ivory dark:hover:bg-slate-800 rounded-xl transition-colors me-1"
            title={tr("auto.79916289")}
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Conversations Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[550px]">
        {/* Conversations Sidebar (4 cols) */}
        <div className="lg:col-span-4 bg-surface dark:bg-slate-900 rounded-[24px] border border-slate-200/80 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] p-4 flex flex-col justify-between">
          <div className="space-y-3 flex-1 overflow-y-auto max-h-[500px] pe-1">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <span className="text-xs font-bold text-charcoal dark:text-white flex items-center gap-1.5">
                {activeChannel === "meta" ? (
                  <>
                    <Globe className="w-3.5 h-3.5 text-[#C9A27E]" />
                    {tr("auto.f7536a68")}
                  </>
                ) : (
                  <>
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                    {tr("auto.f98d5c67")}
                  </>
                )}
              </span>
              <span className="text-[11px] text-warm-gray">
                {activeChannel === "meta" ? metaConversations.length : waConversations.length} {tr("auto.312a3486")}
              </span>
            </div>

            {/* Meta Channel List */}
            {activeChannel === "meta" &&
              (isLoadingMetaConvs ? (
                <div className="py-16 flex flex-col items-center justify-center gap-2 text-warm-gray">
                  <LoadingSpinner />
                  <span className="text-xs">{tr("auto.9aa5a887")}</span>
                </div>
              ) : metaConvsError ? (
                <div className="p-4 bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-400 rounded-2xl text-xs space-y-2 text-center">
                  <AlertTriangle className="w-5 h-5 mx-auto" />
                  <p>{metaConvsError}</p>
                  <button
                    onClick={() => fetchMetaConversations(metaPage)}
                    className="btn-primary text-[11px] py-1 px-3"
                  >
                    {tr("auto.2e47b5f2")}
                  </button>
                </div>
              ) : metaConversations.length === 0 ? (
                <div className="py-16 text-center text-xs text-warm-gray space-y-2">
                  <MessageSquare className="w-8 h-8 mx-auto text-warm-gray/40" />
                  <p>{tr("auto.64152551")}</p>
                </div>
              ) : (
                metaConversations.map((conv) => {
                  const isSelected = selectedMetaConv?.id === conv.id;
                  const custName =
                    conv.customerName || conv.customerEmail || tr("auto.2313daf0", { v0: conv.id.slice(-4) });
                  const convPlatform = (conv.platform || "facebook").toLowerCase();
                  const isInstagram = convPlatform.includes("insta");

                  return (
                    <div
                      key={conv.id}
                      onClick={() => setSelectedMetaConv(conv)}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                        isSelected
                          ? "bg-[#F5EBE1] dark:bg-[#342B23] border-[#C9A27E] shadow-xs"
                          : "bg-ivory/60 dark:bg-[#241E19] border-slate-200/80 dark:border-slate-800 hover:bg-ivory"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative shrink-0">
                            {conv.customerAvatar ? (
                              <SafeRemoteImage
                                src={conv.customerAvatar}
                                alt={custName}
                                className="w-9 h-9 rounded-full object-cover border border-slate-200"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-surface dark:bg-slate-800 border border-slate-200 flex items-center justify-center text-charcoal dark:text-slate-200">
                                <User className="w-4 h-4" />
                              </div>
                            )}
                            <span
                              className={`absolute -bottom-0.5 -start-0.5 px-1 py-0.2 rounded-full text-white text-[9px] font-bold ${
                                isInstagram ? "bg-gradient-to-tr from-amber-500 to-purple-600" : "bg-blue-600"
                              }`}
                            >
                              {isInstagram ? "IG" : "FB"}
                            </span>
                          </div>

                          <div className="min-w-0">
                            <h4 className="text-xs font-bold text-charcoal dark:text-white truncate">{custName}</h4>
                            <p className="text-[11px] text-warm-gray truncate mt-0.5">
                              {formatTextDisplay(conv.lastMessage || tr("auto.597ce5a6"))}
                            </p>
                          </div>
                        </div>

                        {conv.lastMessageTime && (
                          <span className="text-[10px] text-warm-gray shrink-0">
                            {formatDateDisplay(conv.lastMessageTime)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              ))}

            {/* WhatsApp Channel List */}
            {activeChannel === "whatsapp" &&
              (isLoadingWaConvs ? (
                <div className="py-16 flex flex-col items-center justify-center gap-2 text-warm-gray">
                  <LoadingSpinner />
                  <span className="text-xs">{tr("auto.f40edb6b")}</span>
                </div>
              ) : waConvsError ? (
                <div className="p-4 bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-400 rounded-2xl text-xs space-y-2 text-center">
                  <AlertTriangle className="w-5 h-5 mx-auto" />
                  <p>{waConvsError}</p>
                  <button
                    onClick={() => fetchWhatsAppConversations(waPage)}
                    className="btn-primary text-[11px] py-1 px-3"
                  >
                    {tr("auto.2e47b5f2")}
                  </button>
                </div>
              ) : waConversations.length === 0 ? (
                <div className="py-16 text-center text-xs text-warm-gray space-y-2">
                  <MessageCircle className="w-8 h-8 mx-auto text-warm-gray/40" />
                  <p>{tr("auto.9b55285e")}</p>
                </div>
              ) : (
                waConversations.map((conv) => {
                  const isSelected = selectedWaConv?.conversationKey === conv.conversationKey;
                  const displayName = conv.customerName || conv.phone;

                  return (
                    <div
                      key={conv.conversationKey}
                      onClick={() => setSelectedWaConv(conv)}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                        isSelected
                          ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 shadow-xs"
                          : "bg-ivory/60 dark:bg-[#241E19] border-slate-200/80 dark:border-slate-800 hover:bg-ivory"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative shrink-0">
                            <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-900/60 border border-emerald-300 dark:border-emerald-700 flex items-center justify-center text-emerald-800 dark:text-emerald-200 font-bold">
                              <Phone className="w-4 h-4" />
                            </div>
                            <span className="absolute -bottom-0.5 -start-0.5 bg-emerald-600 text-white rounded-full p-0.5">
                              <MessageCircle className="w-2.5 h-2.5" />
                            </span>
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h4 className="text-xs font-bold text-charcoal dark:text-white truncate">
                                {displayName}
                              </h4>
                              {conv.windowOpen ? (
                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold">
                                  {tr("auto.a036c9df")}
                                </span>
                              ) : (
                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-500/15 text-slate-500 dark:text-slate-400 font-medium">
                                  {tr("auto.17a45aa7")}
                                </span>
                              )}
                            </div>
                            {conv.customerName && (
                              <p className="text-[10px] text-warm-gray dir-ltr text-right mt-0.5">{conv.phone}</p>
                            )}
                            <p className="text-[11px] text-warm-gray truncate mt-0.5">
                              {formatTextDisplay(conv.lastMessageText || tr("auto.597ce5a6"))}
                            </p>
                          </div>
                        </div>

                        {conv.lastMessageAt && (
                          <span className="text-[10px] text-warm-gray shrink-0">
                            {formatDateDisplay(conv.lastMessageAt)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              ))}
          </div>

          {/* Pagination */}
          {((activeChannel === "meta" && metaTotalPages > 1) || (activeChannel === "whatsapp" && waTotalPages > 1)) && (
            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
              <span className="text-[11px] text-warm-gray">
                {tr("auto.d7c1bd63")} {activeChannel === "meta" ? metaPage : waPage} {tr("auto.aa7099e2")}{" "}
                {activeChannel === "meta" ? metaTotalPages : waTotalPages}
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() =>
                    activeChannel === "meta"
                      ? setMetaPage((prev) => Math.max(1, prev - 1))
                      : setWaPage((prev) => Math.max(1, prev - 1))
                  }
                  disabled={
                    (activeChannel === "meta" ? metaPage : waPage) <= 1 ||
                    (activeChannel === "meta" ? isLoadingMetaConvs : isLoadingWaConvs)
                  }
                  className="p-1 rounded-lg border border-slate-200 disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  onClick={() =>
                    activeChannel === "meta"
                      ? setMetaPage((prev) => Math.min(metaTotalPages, prev + 1))
                      : setWaPage((prev) => Math.min(waTotalPages, prev + 1))
                  }
                  disabled={
                    (activeChannel === "meta" ? metaPage >= metaTotalPages : waPage >= waTotalPages) ||
                    (activeChannel === "meta" ? isLoadingMetaConvs : isLoadingWaConvs)
                  }
                  className="p-1 rounded-lg border border-slate-200 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Messages Stream Pane (8 cols) */}
        <div className="lg:col-span-8 bg-surface dark:bg-slate-900 rounded-[24px] border border-slate-200/80 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] p-6 flex flex-col justify-between min-h-[500px]">
          {activeChannel === "meta" ? (
            selectedMetaConv ? (
              <>
                {/* Meta Chat Header */}
                <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-ivory border border-slate-200 flex items-center justify-center text-charcoal font-bold text-sm">
                      {selectedMetaConv.customerName ? selectedMetaConv.customerName[0] : "U"}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-charcoal dark:text-white">
                        {selectedMetaConv.customerName ||
                          selectedMetaConv.customerEmail ||
                          tr("auto.b9fc12c8", { v0: selectedMetaConv.id })}
                      </h3>
                      <p className="text-[11px] text-warm-gray flex items-center gap-1 mt-0.5">
                        <Globe className="w-3 h-3 text-[#C9A27E]" />
                        <span>{tr("auto.caf7f804")}</span>
                        <span className="font-semibold capitalize text-charcoal dark:text-slate-300">
                          {selectedMetaConv.platform || "Meta"}
                        </span>
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => fetchMetaMessagesList(selectedMetaConv.id)}
                    className="p-2 rounded-xl border border-slate-200 text-warm-gray hover:text-charcoal transition-colors"
                    title={tr("auto.3470cf9d")}
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>

                {/* Meta Chat Messages List */}
                <div className="flex-1 py-6 overflow-y-auto space-y-4 max-h-[380px] my-2 pe-2">
                  {isLoadingMetaMessages ? (
                    <div className="py-20 flex flex-col items-center justify-center gap-2 text-warm-gray">
                      <LoadingSpinner />
                      <span className="text-xs">{tr("auto.99e9a880")}</span>
                    </div>
                  ) : metaMessagesError ? (
                    <div className="p-4 bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-400 rounded-2xl text-xs space-y-2 text-center my-auto">
                      <AlertTriangle className="w-5 h-5 mx-auto" />
                      <p>{metaMessagesError}</p>
                      <button
                        onClick={() => fetchMetaMessagesList(selectedMetaConv.id)}
                        className="btn-primary text-xs py-1 px-3"
                      >
                        {tr("auto.2e47b5f2")}
                      </button>
                    </div>
                  ) : metaMessages.length === 0 ? (
                    <div className="py-20 text-center text-xs text-warm-gray my-auto">{tr("auto.f7b42595")}</div>
                  ) : (
                    <>
                      {metaMessages.map((msg, idx) => {
                        const isFromCustomer =
                          msg.sender === "CUSTOMER" ||
                          msg.isCustomer ||
                          msg.from === "customer" ||
                          (msg.senderId && msg.senderId !== "page");
                        const text = msg.text || msg.content || msg.message || "";

                        return (
                          <div
                            key={msg.id || idx}
                            className={`flex flex-col ${isFromCustomer ? "items-start" : "items-end"}`}
                          >
                            <div
                              className={`max-w-[75%] p-3.5 rounded-2xl text-xs space-y-1 ${
                                isFromCustomer
                                  ? "bg-ivory dark:bg-[#241E19] text-charcoal dark:text-slate-100 rounded-tr-none border border-slate-200/80 dark:border-slate-800"
                                  : "bg-[#C9A27E] text-white rounded-tl-none shadow-xs font-medium"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-3 text-[10px] opacity-75 mb-1">
                                <span className="font-bold">
                                  {isFromCustomer
                                    ? selectedMetaConv.customerName || tr("auto.8adba91e")
                                    : tr("auto.db52ccb4")}
                                </span>
                                {msg.createdAt && (
                                  <span className="flex items-center gap-0.5">
                                    <Clock className="w-3 h-3" />
                                    {formatDateDisplay(msg.createdAt)}
                                  </span>
                                )}
                              </div>
                              <p className="leading-relaxed whitespace-pre-wrap">{text}</p>
                              <SafeRemoteImage
                                src={msg.mediaUrl}
                                alt="media"
                                className="w-full max-h-48 object-cover rounded-xl mt-2 border border-black/10"
                              />
                            </div>
                          </div>
                        );
                      })}
                      <div ref={messagesEndRef} />
                    </>
                  )}
                </div>

                {/* Reply Area for Meta */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  {!canReply && (
                    <div className="p-3 bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 rounded-2xl text-xs flex items-center gap-2">
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>{tr("auto.07327c92")}</span>
                    </div>
                  )}

                  {canReply && !isSupportedMetaPlatform && (
                    <div className="p-3 bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 rounded-2xl text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{tr("auto.ad0f848e")}</span>
                    </div>
                  )}

                  {canReply && isSupportedMetaPlatform && metaWindowNotice && (
                    <div
                      className={`p-3 border rounded-2xl text-xs flex items-center gap-2 ${
                        isMetaWindowExpired
                          ? "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-400"
                          : "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400"
                      }`}
                    >
                      {isMetaWindowExpired ? (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                      ) : (
                        <Clock className="w-4 h-4 shrink-0" />
                      )}
                      <span>{metaWindowNotice}</span>
                    </div>
                  )}

                  {sendError && (
                    <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-400 rounded-2xl text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{sendError}</span>
                    </div>
                  )}

                  <form onSubmit={handleSendMessage} className="space-y-2">
                    <div className="relative">
                      <textarea
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        disabled={isSending || isMetaWindowExpired || !canReply || !isSupportedMetaPlatform}
                        placeholder={
                          !canReply
                            ? tr("auto.1336a5b9")
                            : isMetaWindowExpired
                              ? tr("auto.2093fe7a")
                              : tr("auto.22a5e030")
                        }
                        rows={2}
                        maxLength={1000}
                        className="w-full p-3.5 bg-ivory/60 dark:bg-[#241E19] border border-slate-200 dark:border-slate-800 rounded-2xl text-xs text-charcoal dark:text-slate-100 placeholder:text-warm-gray focus:outline-none focus:border-[#C9A27E] disabled:opacity-50 disabled:cursor-not-allowed resize-none"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] ${
                          replyText.length > 1000 ? "text-red-500 font-bold" : "text-warm-gray"
                        }`}
                      >
                        {replyText.length} / 1000
                      </span>

                      <button
                        type="submit"
                        disabled={!canSubmit}
                        className="btn-primary py-2 px-4 text-xs flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {isSending ? (
                          <>
                            <LoadingSpinner />
                            <span>{tr("auto.b303cc20")}</span>
                          </>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5" />
                            <span>{tr("auto.d6019588")}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              </>
            ) : (
              <div className="my-auto py-20 text-center text-xs text-warm-gray space-y-2">
                <MessageSquare className="w-12 h-12 mx-auto text-warm-gray/30" />
                <p className="font-bold text-sm text-charcoal dark:text-slate-300">{tr("auto.25044cfe")}</p>
              </div>
            )
          ) : selectedWaConv ? (
            /* WhatsApp Chat Pane */
            <>
              {/* WhatsApp Chat Header */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-900/60 border border-emerald-300 dark:border-emerald-700 flex items-center justify-center text-emerald-800 dark:text-emerald-200 font-bold text-sm">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-charcoal dark:text-white flex items-center gap-2">
                      <span>{selectedWaConv.customerName || selectedWaConv.phone}</span>
                      {selectedWaConv.windowOpen ? (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold">
                          {tr("auto.b1e2a56f")}
                        </span>
                      ) : (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-400 font-bold">
                          {tr("auto.b1a29331")}
                        </span>
                      )}
                    </h3>
                    <p className="text-[11px] text-warm-gray flex items-center gap-1 mt-0.5 dir-ltr text-right">
                      <MessageCircle className="w-3 h-3 text-emerald-600" />
                      <span>{selectedWaConv.phone}</span>
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => fetchWhatsAppMessagesList(selectedWaConv.conversationKey)}
                  className="p-2 rounded-xl border border-slate-200 text-warm-gray hover:text-charcoal transition-colors"
                  title={tr("auto.3470cf9d")}
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>

              {/* WhatsApp Chat Messages List */}
              <div className="flex-1 py-6 overflow-y-auto space-y-4 max-h-[380px] my-2 pe-2">
                {isLoadingWaMessages ? (
                  <div className="py-20 flex flex-col items-center justify-center gap-2 text-warm-gray">
                    <LoadingSpinner />
                    <span className="text-xs">{tr("auto.339ec8c3")}</span>
                  </div>
                ) : waMessagesError ? (
                  <div className="p-4 bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-400 rounded-2xl text-xs space-y-2 text-center my-auto">
                    <AlertTriangle className="w-5 h-5 mx-auto" />
                    <p>{waMessagesError}</p>
                    <button
                      onClick={() => fetchWhatsAppMessagesList(selectedWaConv.conversationKey)}
                      className="btn-primary text-xs py-1 px-3"
                    >
                      {tr("auto.2e47b5f2")}
                    </button>
                  </div>
                ) : sortedWaMessages.length === 0 ? (
                  <div className="py-20 text-center text-xs text-warm-gray my-auto">{tr("auto.f7b42595")}</div>
                ) : (
                  <>
                    {sortedWaMessages.map((msg, idx) => {
                      const isInbound = (msg.direction || "").toUpperCase() === "INBOUND";

                      return (
                        <div key={msg.id || idx} className={`flex flex-col ${isInbound ? "items-start" : "items-end"}`}>
                          <div
                            className={`max-w-[75%] p-3.5 rounded-2xl text-xs space-y-1.5 ${
                              isInbound
                                ? "bg-ivory dark:bg-[#241E19] text-charcoal dark:text-slate-100 rounded-tr-none border border-slate-200/80 dark:border-slate-800"
                                : "bg-emerald-700 text-white rounded-tl-none shadow-xs font-medium"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3 text-[10px] opacity-80 border-b border-black/10 dark:border-white/10 pb-1">
                              <span className="font-bold">
                                {isInbound ? selectedWaConv.customerName || selectedWaConv.phone : tr("auto.b25f1bb4")}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {msg.createdAt && (
                                  <span className="flex items-center gap-0.5">
                                    <Clock className="w-3 h-3" />
                                    {formatDateDisplay(msg.createdAt)}
                                  </span>
                                )}
                                {!isInbound && renderWaStatus(msg.status)}
                              </div>
                            </div>
                            <p className="leading-relaxed whitespace-pre-wrap">{msg.body}</p>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </>
                )}
              </div>

              {/* Reply Area for WhatsApp */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                {!canReply && (
                  <div className="p-3 bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 rounded-2xl text-xs flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>{tr("auto.07327c92")}</span>
                  </div>
                )}

                {canReply && waWindowNotice && (
                  <div
                    className={`p-3 border rounded-2xl text-xs flex items-center gap-2 ${
                      isWaWindowExpired
                        ? "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-400"
                        : "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400"
                    }`}
                  >
                    {isWaWindowExpired ? (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    ) : (
                      <Clock className="w-4 h-4 shrink-0" />
                    )}
                    <span>{waWindowNotice}</span>
                  </div>
                )}

                {sendError && (
                  <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-400 rounded-2xl text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{sendError}</span>
                  </div>
                )}

                <form onSubmit={handleSendMessage} className="space-y-2">
                  <div className="relative">
                    <textarea
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      disabled={isSending || isWaWindowExpired || !canReply}
                      placeholder={
                        !canReply ? tr("auto.1336a5b9") : isWaWindowExpired ? tr("auto.acc3f71a") : tr("auto.986ba39c")
                      }
                      rows={2}
                      maxLength={1000}
                      className="w-full p-3.5 bg-ivory/60 dark:bg-[#241E19] border border-slate-200 dark:border-slate-800 rounded-2xl text-xs text-charcoal dark:text-slate-100 placeholder:text-warm-gray focus:outline-none focus:border-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] ${replyText.length > 1000 ? "text-red-500 font-bold" : "text-warm-gray"}`}
                    >
                      {replyText.length} / 1000
                    </span>

                    <button
                      type="submit"
                      disabled={!canSubmit}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-4 rounded-xl text-xs flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                    >
                      {isSending ? (
                        <>
                          <LoadingSpinner />
                          <span>{tr("auto.b303cc20")}</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          <span>{tr("auto.d6019588")}</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </>
          ) : (
            <div className="my-auto py-20 text-center text-xs text-warm-gray space-y-2">
              <MessageCircle className="w-12 h-12 mx-auto text-warm-gray/30" />
              <p className="font-bold text-sm text-charcoal dark:text-slate-300">{tr("auto.4a2717b5")}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ConversationsPage;
