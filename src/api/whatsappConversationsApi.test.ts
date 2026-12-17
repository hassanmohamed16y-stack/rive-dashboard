import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import {
  getWhatsAppConversations,
  getWhatsAppConversationMessages,
  sendWhatsAppConversationMessage,
  testWhatsAppMessage,
} from "./whatsappConversationsApi";

vi.mock("./apiClient");

describe("whatsappConversationsApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getWhatsAppConversations", () => {
    it("fetches list of whatsapp conversations from GET /api/v1/admin/whatsapp/conversations", async () => {
      const mockData = {
        data: [
          {
            conversationKey: "conv_key_123",
            phone: "+20 10****5678",
            lastMessageText: "مرحباً، هل الطلب جاهز؟",
            lastMessageAt: "2025-01-01T12:00:00Z",
            lastDirection: "INBOUND",
            inboundCount: 3,
            windowOpen: true,
            windowExpiresAt: "2025-01-02T12:00:00Z",
            customerName: "Ahmad Mohsen",
          },
        ],
        meta: { limit: 10, hasMore: true, nextCursor: "cur_abc" },
      };

      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockData });

      const res = await getWhatsAppConversations(null, 10);

      expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/whatsapp/conversations", {
        params: { limit: 10 },
      });
      expect(res.data).toHaveLength(1);
      expect(res.data[0].conversationKey).toBe("conv_key_123");
      expect(res.data[0].phone).toBe("+20 10****5678");
      expect(res.data[0].windowOpen).toBe(true);
      expect(res.meta).toEqual({ limit: 10, hasMore: true, nextCursor: "cur_abc" });

      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockData });
      await getWhatsAppConversations("cur_abc", 10);
      expect(apiClient.get).toHaveBeenLastCalledWith("/api/v1/admin/whatsapp/conversations", {
        params: { limit: 10, cursor: "cur_abc" },
      });
    });
  });

  describe("getWhatsAppConversationMessages", () => {
    it("fetches messages for a conversation via GET /api/v1/admin/whatsapp/conversations/:key/messages", async () => {
      const mockData = {
        conversation: {
          conversationKey: "conv_key_123",
          phone: "+20 10****5678",
          windowOpen: true,
          windowExpiresAt: "2025-01-02T12:00:00Z",
          customerName: "Ahmad Mohsen",
        },
        messages: {
          data: [
            {
              id: "msg_2",
              direction: "OUTBOUND",
              messageType: "text",
              body: "نعم، جاري تجهيز الطلب.",
              status: "DELIVERED",
              createdAt: "2025-01-01T12:05:00Z",
            },
            {
              id: "msg_1",
              direction: "INBOUND",
              messageType: "text",
              body: "مرحباً، هل الطلب جاهز؟",
              status: "RECEIVED",
              createdAt: "2025-01-01T12:00:00Z",
            },
          ],
          meta: { limit: 10, hasMore: false, nextCursor: null },
        },
      };

      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockData });

      const result = await getWhatsAppConversationMessages("conv_key_123", null, 10);

      expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/whatsapp/conversations/conv_key_123/messages", {
        params: { limit: 10 },
      });
      expect(result.conversation.conversationKey).toBe("conv_key_123");
      expect(result.messages.data).toHaveLength(2);
      expect(result.messages.data[0].status).toBe("DELIVERED");
    });
  });

  describe("sendWhatsAppConversationMessage", () => {
    it("sends message via POST /api/v1/admin/whatsapp/conversations/:key/messages", async () => {
      const mockCreatedMessage = {
        id: "msg_new",
        direction: "OUTBOUND",
        messageType: "text",
        body: "تم شحن طلبك بنجاح",
        status: "SENT",
        createdAt: "2025-01-01T12:10:00Z",
      };

      vi.mocked(apiClient.post).mockResolvedValueOnce({ data: mockCreatedMessage });

      const result = await sendWhatsAppConversationMessage("conv_key_123", "  تم شحن طلبك بنجاح  ");

      expect(apiClient.post).toHaveBeenCalledWith("/api/v1/admin/whatsapp/conversations/conv_key_123/messages", {
        text: "تم شحن طلبك بنجاح",
      });
      expect(result).toEqual(mockCreatedMessage);
    });

    describe("testWhatsAppMessage", () => {
      it("sends whatsapp test via POST /api/v1/admin/notifications/whatsapp/test with recipientPhoneNumber and message", async () => {
        vi.mocked(apiClient.post).mockResolvedValueOnce({
          data: { success: true, message: "sent" },
        });

        const result = await testWhatsAppMessage("+201234567890", "اختبار");

        expect(apiClient.post).toHaveBeenCalledWith("/api/v1/admin/notifications/whatsapp/test", {
          recipientPhoneNumber: "+201234567890",
          message: "اختبار",
        });
        expect(result.success).toBe(true);
      });
    });
  });
});
