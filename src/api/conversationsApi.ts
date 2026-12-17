import apiClient from "./apiClient";
import { logSafe } from "../utils/logSafe";

export interface MetaMessage {
  id: string;
  conversationId?: string;
  senderId?: string;
  senderName?: string;
  isCustomer?: boolean;
  from?: "customer" | "page" | "agent" | string;
  sender?: "CUSTOMER" | "ADMIN" | string;
  text?: string;
  content?: string;
  message?: string;
  createdAt: string;
  mediaUrl?: string;
  rawPayload?: unknown;
  [key: string]: unknown;
}

export interface MetaConversation {
  id: string;
  platform?: "facebook" | "instagram" | "meta" | string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  customerAvatar?: string;
  lastMessage?: string;
  lastMessageTime?: string;
  updatedAt?: string;
  unreadCount?: number;
  status?: string;
  [key: string]: unknown;
}

export interface ConversationsResponse {
  conversations: MetaConversation[];
  total: number;
  page: number;
  totalPages: number;
}

/**
 * جلب قائمة المحادثات (GET /api/v1/admin/meta/conversations)
 */
export const getConversations = async (page = 1, limit = 10): Promise<ConversationsResponse> => {
  try {
    const response = await apiClient.get("/api/v1/admin/meta/conversations", {
      params: { page, limit },
    });
    const data = response.data;
    let list: MetaConversation[] = [];

    if (Array.isArray(data)) {
      list = data;
    } else if (data && typeof data === "object") {
      if (Array.isArray(data.conversations)) list = data.conversations;
      else if (Array.isArray(data.data)) list = data.data;
      else if (Array.isArray(data.items)) list = data.items;
    }

    const total = data?.total || data?.count || list.length;
    const totalPages = data?.totalPages || Math.ceil(total / limit) || 1;

    return {
      conversations: list,
      total,
      page: data?.page || page,
      totalPages,
    };
  } catch (err: unknown) {
    console.warn("تعذر جلب المحادثات من السيرفر:", logSafe(err));
    throw err;
  }
};

/**
 * جلب رسائل محادثة معينة (GET /api/v1/admin/meta/conversations/:id/messages)
 */
export const getConversationMessages = async (id: string): Promise<MetaMessage[]> => {
  try {
    const response = await apiClient.get(`/api/v1/admin/meta/conversations/${encodeURIComponent(id)}/messages`);
    const data = response.data;

    let list: MetaMessage[] = [];
    let metaData: Record<string, unknown> | undefined = undefined;

    if (Array.isArray(data)) {
      list = data;
    } else if (data && typeof data === "object") {
      if (Array.isArray(data.messages)) {
        list = data.messages;
      } else if (data.messages && typeof data.messages === "object") {
        if (Array.isArray(data.messages.data)) list = data.messages.data;
        if (data.messages.meta) metaData = data.messages.meta as Record<string, unknown>;
      } else if (Array.isArray(data.data)) {
        list = data.data;
      } else if (Array.isArray(data.items)) {
        list = data.items;
      }

      if (!metaData && data.meta && typeof data.meta === "object") {
        metaData = data.meta as Record<string, unknown>;
      }
    }

    if (metaData) {
      Object.assign(list, { meta: metaData });
    }

    return list;
  } catch (err: unknown) {
    console.warn(`تعذر جلب رسائل المحادثة ${id}:`, logSafe(err));
    throw err;
  }
};

/**
 * إرسال رسالة رد على المحادثة (POST /api/v1/admin/meta/conversations/:id/messages)
 */
export const sendConversationMessage = async (conversationId: string, text: string): Promise<MetaMessage> => {
  try {
    const response = await apiClient.post(
      `/api/v1/admin/meta/conversations/${encodeURIComponent(conversationId)}/messages`,
      {
        text: text.trim(),
      },
    );
    return response.data;
  } catch (err: unknown) {
    console.warn(`تعذر إرسال الرسالة إلى المحادثة ${conversationId}:`, logSafe(err));
    throw err;
  }
};

export default {
  getConversations,
  getConversationMessages,
  sendConversationMessage,
};
