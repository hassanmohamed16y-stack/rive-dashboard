import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import { getConversations, getConversationMessages, sendConversationMessage } from "./conversationsApi";

vi.mock("./apiClient");

describe("conversationsApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getConversations", () => {
    it("fetches list of conversations from GET /api/v1/admin/meta/conversations", async () => {
      const mockData = {
        conversations: [
          {
            id: "conv-1",
            platform: "facebook",
            customerName: "Sarah Ahmed",
            lastMessage: "Hello, is this product available?",
          },
        ],
        total: 1,
        page: 1,
        totalPages: 1,
      };

      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockData });

      const res = await getConversations(1, 10);

      expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/meta/conversations", {
        params: { page: 1, limit: 10 },
      });
      expect(res.conversations).toHaveLength(1);
      expect(res.conversations[0].id).toBe("conv-1");
      expect(res.total).toBe(1);
    });
  });

  describe("getConversationMessages", () => {
    it("fetches messages for a conversation and attaches meta if present", async () => {
      const mockData = {
        conversation: { id: "conv-1", platform: "facebook" },
        messages: {
          data: [
            {
              id: "msg-2",
              sender: "ADMIN",
              text: "Yes, it is available!",
              createdAt: "2025-01-01T12:00:00Z",
            },
            {
              id: "msg-1",
              sender: "CUSTOMER",
              text: "Hello, is this product available?",
              createdAt: "2025-01-01T11:00:00Z",
            },
          ],
          meta: { page: 1, totalPages: 2, total: 15 },
        },
      };

      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockData });

      const messages = await getConversationMessages("conv-1");

      expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/meta/conversations/conv-1/messages");
      expect(messages).toHaveLength(2);
      expect(messages[0].id).toBe("msg-2");
      expect((messages as { meta?: { totalPages: number } }).meta?.totalPages).toBe(2);
    });
  });

  describe("sendConversationMessage", () => {
    it("sends message via POST /api/v1/admin/meta/conversations/:id/messages", async () => {
      const mockCreatedMessage = {
        id: "msg-new",
        conversationId: "conv-1",
        sender: "ADMIN",
        text: "Hello customer!",
        createdAt: "2025-01-01T12:05:00Z",
      };

      vi.mocked(apiClient.post).mockResolvedValueOnce({ data: mockCreatedMessage });

      const result = await sendConversationMessage("conv-1", "  Hello customer!  ");

      expect(apiClient.post).toHaveBeenCalledWith("/api/v1/admin/meta/conversations/conv-1/messages", {
        text: "Hello customer!",
      });
      expect(result).toEqual(mockCreatedMessage);
    });
  });
});
