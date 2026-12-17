import apiClient from "./apiClient";
import { logSafe } from "../utils/logSafe";

export interface WhatsAppConversation {
  conversationKey: string;
  phone: string;
  lastMessageText?: string;
  lastMessageAt?: string;
  lastDirection?: "INBOUND" | "OUTBOUND" | string;
  inboundCount?: number;
  windowOpen: boolean;
  windowExpiresAt?: string | null;
  customerName?: string | null;
}

/** Keyset pagination (RIV-REV-010): pass `nextCursor` back as `cursor` to get the next page. */
export interface WhatsAppConversationsMeta {
  limit: number;
  hasMore: boolean;
  nextCursor: string | null;
}

export interface WhatsAppConversationsResponse {
  data: WhatsAppConversation[];
  meta: WhatsAppConversationsMeta;
}

export interface WhatsAppMessage {
  id: string;
  direction: "INBOUND" | "OUTBOUND" | string;
  messageType?: string;
  body: string;
  status: "SENT" | "DELIVERED" | "READ" | "FAILED" | "RECEIVED" | string;
  createdAt: string;
}

export interface WhatsAppTestResponse {
  success?: boolean;
  message?: string;
  [key: string]: unknown;
}

export interface WhatsAppMessagesResponse {
  conversation: {
    conversationKey: string;
    phone: string;
    windowOpen: boolean;
    windowExpiresAt: string | null;
    customerName: string | null;
  };
  messages: {
    data: WhatsAppMessage[];
    meta: WhatsAppConversationsMeta;
  };
}

/**
 * جلب قائمة محادثات واتساب (GET /api/v1/admin/whatsapp/conversations)
 */
export const getWhatsAppConversations = async (
  cursor: string | null = null,
  limit = 10,
): Promise<WhatsAppConversationsResponse> => {
  try {
    const response = await apiClient.get("/api/v1/admin/whatsapp/conversations", {
      params: { limit, ...(cursor ? { cursor } : {}) },
    });
    const data = response.data;

    const list: WhatsAppConversation[] = Array.isArray(data?.data) ? data.data : [];
    const meta: WhatsAppConversationsMeta = {
      limit: data?.meta?.limit ?? limit,
      hasMore: Boolean(data?.meta?.hasMore),
      nextCursor: data?.meta?.nextCursor ?? null,
    };

    return {
      data: list,
      meta,
    };
  } catch (err: unknown) {
    console.warn("تعذر جلب محادثات واتساب من السيرفر:", logSafe(err));
    throw err;
  }
};

/**
 * جلب رسائل محادثة واتساب (GET /api/v1/admin/whatsapp/conversations/:conversationKey/messages)
 */
export const getWhatsAppConversationMessages = async (
  conversationKey: string,
  cursor: string | null = null,
  limit = 10,
): Promise<WhatsAppMessagesResponse> => {
  try {
    const response = await apiClient.get(
      `/api/v1/admin/whatsapp/conversations/${encodeURIComponent(conversationKey)}/messages`,
      {
        params: { limit, ...(cursor ? { cursor } : {}) },
      },
    );
    const resData = response.data;

    const conversation = resData?.conversation || {
      conversationKey,
      phone: "",
      windowOpen: false,
      windowExpiresAt: null,
      customerName: null,
    };

    const messageList: WhatsAppMessage[] = Array.isArray(resData?.messages?.data)
      ? resData.messages.data
      : Array.isArray(resData?.messages)
        ? resData.messages
        : [];

    const meta: WhatsAppConversationsMeta = {
      limit: resData?.messages?.meta?.limit ?? limit,
      hasMore: Boolean(resData?.messages?.meta?.hasMore),
      nextCursor: resData?.messages?.meta?.nextCursor ?? null,
    };

    return {
      conversation,
      messages: {
        data: messageList,
        meta,
      },
    };
  } catch (err: unknown) {
    console.warn(`تعذر جلب رسائل محادثة واتساب ${conversationKey}:`, logSafe(err));
    throw err;
  }
};

/**
 * إرسال رسالة واتساب (POST /api/v1/admin/whatsapp/conversations/:conversationKey/messages)
 */
export const sendWhatsAppConversationMessage = async (
  conversationKey: string,
  text: string,
): Promise<WhatsAppMessage & { persisted?: boolean }> => {
  try {
    const response = await apiClient.post(
      `/api/v1/admin/whatsapp/conversations/${encodeURIComponent(conversationKey)}/messages`,
      {
        text: text.trim(),
      },
    );
    return response.data;
  } catch (err: unknown) {
    console.warn(`تعذر إرسال رسالة واتساب للمحادثة ${conversationKey}:`, logSafe(err));
    throw err;
  }
};

/**
 * اختبار إرسال رسالة واتساب (POST /api/v1/admin/notifications/whatsapp/test)
 *
 * Deliberately has no screen yet (A6): the backend route exists and the request is contract-tested,
 * but the dashboard has no "send a test message" feature, and one is not added just to use this
 * helper. When a screen is added, it must send a number in international format (the backend
 * accepts +?[1-9]\d{1,14}, so a local number starting with 0 is refused with 400).
 */
export const testWhatsAppMessage = async (toPhone: string, message: string): Promise<WhatsAppTestResponse> => {
  try {
    const response = await apiClient.post("/api/v1/admin/notifications/whatsapp/test", {
      recipientPhoneNumber: toPhone,
      message,
    });
    return response.data?.data || response.data || {};
  } catch (err: unknown) {
    console.warn("تعذر اختبار رسالة واتساب:", logSafe(err));
    throw err;
  }
};

export default {
  getWhatsAppConversations,
  getWhatsAppConversationMessages,
  sendWhatsAppConversationMessage,
  testWhatsAppMessage,
};
