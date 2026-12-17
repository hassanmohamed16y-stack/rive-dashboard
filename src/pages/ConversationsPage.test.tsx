import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import ConversationsPage from "./ConversationsPage";
import * as conversationsApiModule from "../api/conversationsApi";
import * as whatsappConversationsApiModule from "../api/whatsappConversationsApi";
import * as ToastModule from "../components/Toast";
import * as RoleContextModule from "../context/RoleContext";

vi.mock("../api/conversationsApi");
vi.mock("../api/whatsappConversationsApi");
vi.mock("../components/Toast", () => ({
  useToast: vi.fn(),
}));
vi.mock("../context/RoleContext", () => ({
  useRole: vi.fn(),
}));

// NOTE: role queries use `hidden: true` — the accessibility-visibility check calls
// getComputedStyle on every ancestor and made these tests 40x slower on CI runners.
describe("ConversationsPage", () => {
  const mockShowSuccess = vi.fn();
  const mockShowError = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    vi.restoreAllMocks();

    // Mock scrollIntoView for jsdom
    window.HTMLElement.prototype.scrollIntoView = vi.fn();

    (ToastModule.useToast as ReturnType<typeof vi.fn>).mockReturnValue({
      showSuccess: mockShowSuccess,
      showError: mockShowError,
    });

    (RoleContextModule.useRole as ReturnType<typeof vi.fn>).mockReturnValue({
      currentRole: "full_admin",
      role: "full_admin",
      hasPermission: vi.fn((perm: string) => perm === "conversations.reply"),
      isLoadingUser: false,
    });

    // Default mock responses for Meta API
    const metaConvsFresh = [
      {
        id: "conv-101",
        platform: "facebook",
        customerName: "Fatima Ali",
        lastMessage: "هل المنتج متوفر؟",
        lastMessageTime: new Date().toISOString(),
      },
    ];

    vi.mocked(conversationsApiModule.getConversations).mockResolvedValue({
      conversations: metaConvsFresh,
      total: 1,
      page: 1,
      totalPages: 1,
    });
    vi.mocked(conversationsApiModule.getConversationMessages).mockResolvedValue([
      { id: "m1", sender: "CUSTOMER", text: "مرحبا", createdAt: new Date().toISOString() },
    ]);

    // Default mock responses for WhatsApp API
    const waConvsFresh = [
      {
        conversationKey: "wa_key_001",
        phone: "+20 10****5678",
        lastMessageText: "أين موقع المحل؟",
        lastMessageAt: new Date().toISOString(),
        lastDirection: "INBOUND",
        inboundCount: 2,
        windowOpen: true,
        windowExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 10).toISOString(),
        customerName: "Mahmoud Hassan",
      },
    ];

    vi.mocked(whatsappConversationsApiModule.getWhatsAppConversations).mockResolvedValue({
      data: waConvsFresh,
      meta: { limit: 10, hasMore: false, nextCursor: null },
    });
    vi.mocked(whatsappConversationsApiModule.getWhatsAppConversationMessages).mockResolvedValue({
      conversation: {
        conversationKey: "wa_key_001",
        phone: "+20 10****5678",
        windowOpen: true,
        windowExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 10).toISOString(),
        customerName: "Mahmoud Hassan",
      },
      messages: {
        data: [
          {
            id: "wa_msg_1",
            direction: "INBOUND",
            messageType: "text",
            body: "أين موقع المحل؟",
            status: "RECEIVED",
            createdAt: new Date().toISOString(),
          },
        ],
        meta: { limit: 10, hasMore: false, nextCursor: null },
      },
    });
  });

  describe("Meta (Facebook & Instagram) Channel", () => {
    it("renders conversations list and messages, then sends reply successfully", async () => {
      const recentDate = new Date(Date.now() - 1000 * 60 * 30).toISOString();
      vi.mocked(conversationsApiModule.getConversationMessages).mockResolvedValue([
        {
          id: "msg-1",
          sender: "CUSTOMER",
          text: "مرحبا، هل المنتج متوفر؟",
          createdAt: recentDate,
        },
      ]);

      vi.mocked(conversationsApiModule.sendConversationMessage).mockResolvedValue({
        id: "msg-2",
        conversationId: "conv-101",
        sender: "ADMIN",
        text: "نعم متوفر حالياً",
        createdAt: new Date().toISOString(),
      });

      render(
        <MemoryRouter>
          <ConversationsPage />
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText("مرحبا، هل المنتج متوفر؟")).toBeInTheDocument();
      });

      const textarea = screen.getByPlaceholderText("اكتب ردك للعميل...");
      const sendBtn = screen.getByRole("button", { name: /إرسال الرد/i, hidden: true });

      expect(sendBtn).toBeDisabled();

      fireEvent.change(textarea, { target: { value: "نعم متوفر حالياً" } });
      await waitFor(() => expect(sendBtn).toBeEnabled());

      fireEvent.click(sendBtn);

      await waitFor(() => {
        expect(conversationsApiModule.sendConversationMessage).toHaveBeenCalledWith("conv-101", "نعم متوفر حالياً");
        expect(mockShowSuccess).toHaveBeenCalledWith("تم إرسال الرسالة بنجاح.");
        expect(textarea).toHaveValue("");
      });
    });

    it("handles Meta 429 error responses and keeps typed text in textarea", async () => {
      const axiosError = {
        isAxiosError: true,
        response: {
          status: 429,
          data: { message: "Too many requests" },
        },
      };

      vi.mocked(conversationsApiModule.sendConversationMessage).mockRejectedValueOnce(axiosError);

      render(
        <MemoryRouter>
          <ConversationsPage />
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText("مرحبا")).toBeInTheDocument();
      });

      const textarea = screen.getByPlaceholderText("اكتب ردك للعميل...");
      const sendBtn = screen.getByRole("button", { name: /إرسال الرد/i, hidden: true });
      fireEvent.change(textarea, { target: { value: "رد يتسبب بـ Rate limit" } });
      await waitFor(() => expect(sendBtn).toBeEnabled());

      fireEvent.click(sendBtn);

      await waitFor(() => {
        expect(mockShowError).toHaveBeenCalledWith(
          "تم تجاوز حد إرسال الرسائل عبر Meta، يرجى الانتظار والمحاولة لاحقاً.",
        );
        expect(textarea).toHaveValue("رد يتسبب بـ Rate limit");
      });
    });
  });

  describe("WhatsApp Channel", () => {
    it("switches to WhatsApp tab and loads WhatsApp conversations and messages", async () => {
      render(
        <MemoryRouter>
          <ConversationsPage />
        </MemoryRouter>,
      );

      const whatsappTab = screen.getByRole("button", { name: /WhatsApp/i, hidden: true });
      fireEvent.click(whatsappTab);

      await waitFor(() => {
        expect(whatsappConversationsApiModule.getWhatsAppConversations).toHaveBeenCalledWith(null, 10);
        expect(screen.getByText("أين موقع المحل؟")).toBeInTheDocument();
      });
    });

    it("sends WhatsApp reply successfully, clears input, and re-fetches messages", async () => {
      vi.mocked(whatsappConversationsApiModule.sendWhatsAppConversationMessage).mockResolvedValue({
        id: "wa_msg_2",
        direction: "OUTBOUND",
        messageType: "text",
        body: "عنوان الفرع الرئيسي هو وسط البلد",
        status: "SENT",
        createdAt: new Date().toISOString(),
      });

      render(
        <MemoryRouter>
          <ConversationsPage />
        </MemoryRouter>,
      );

      const whatsappTab = screen.getByRole("button", { name: /WhatsApp/i, hidden: true });
      fireEvent.click(whatsappTab);

      await waitFor(() => {
        expect(screen.getByText("أين موقع المحل؟")).toBeInTheDocument();
      });

      const textarea = screen.getByPlaceholderText("اكتب ردك عبر واتساب...");
      const sendBtn = screen.getByRole("button", { name: /إرسال الرد/i, hidden: true });

      expect(sendBtn).toBeDisabled();

      // The reply box unlocks only after the conversation's messages (and its
      // 24h window) have loaded; on a slow CI runner that can take over 1s.
      await waitFor(() => expect(textarea).toBeEnabled(), { timeout: 5000 });

      fireEvent.change(textarea, { target: { value: " عنوان الفرع الرئيسي هو وسط البلد " } });
      await waitFor(() => expect(sendBtn).toBeEnabled(), { timeout: 5000 });

      fireEvent.click(sendBtn);

      await waitFor(() => {
        expect(whatsappConversationsApiModule.sendWhatsAppConversationMessage).toHaveBeenCalledWith(
          "wa_key_001",
          "عنوان الفرع الرئيسي هو وسط البلد",
        );
        expect(mockShowSuccess).toHaveBeenCalledWith("تم إرسال الرسالة بنجاح.");
        expect(textarea).toHaveValue("");
      });
    });

    it("displays status indicators for WhatsApp messages including FAILED badge", async () => {
      vi.mocked(whatsappConversationsApiModule.getWhatsAppConversationMessages).mockResolvedValue({
        conversation: {
          conversationKey: "wa_key_001",
          phone: "+20 10****5678",
          windowOpen: true,
          windowExpiresAt: null,
          customerName: "Mahmoud Hassan",
        },
        messages: {
          data: [
            {
              id: "m_failed",
              direction: "OUTBOUND",
              messageType: "text",
              body: "فشل إرسال التحديث",
              status: "FAILED",
              createdAt: new Date().toISOString(),
            },
          ],
          meta: { limit: 10, hasMore: false, nextCursor: null },
        },
      });

      render(
        <MemoryRouter>
          <ConversationsPage />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole("button", { name: /WhatsApp/i, hidden: true }));

      await waitFor(() => {
        expect(screen.getByText("فشل إرسال التحديث")).toBeInTheDocument();
        expect(screen.getByText("فشل الإرسال")).toBeInTheDocument();
      });
    });

    it("disables reply input and shows warning when 24h window is expired (windowOpen: false)", async () => {
      vi.mocked(whatsappConversationsApiModule.getWhatsAppConversationMessages).mockResolvedValue({
        conversation: {
          conversationKey: "wa_key_001",
          phone: "+20 10****5678",
          windowOpen: false,
          windowExpiresAt: null,
          customerName: "Mahmoud Hassan",
        },
        messages: {
          data: [
            {
              id: "m_old",
              direction: "INBOUND",
              messageType: "text",
              body: "رسالة قديمة",
              status: "RECEIVED",
              createdAt: new Date(Date.now() - 1000 * 60 * 60 * 30).toISOString(),
            },
          ],
          meta: { limit: 10, hasMore: false, nextCursor: null },
        },
      });

      render(
        <MemoryRouter>
          <ConversationsPage />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole("button", { name: /WhatsApp/i, hidden: true }));

      await waitFor(() => {
        expect(screen.getByPlaceholderText("انتهت نافذة الرد المتاح (24 ساعة)...")).toBeDisabled();
        expect(
          screen.getByText(
            "انتهت نافذة الرد المتاحة (24 ساعة). يسمح واتساب بالرد المباشر فقط خلال 24 ساعة من آخر رسالة للعميل.",
          ),
        ).toBeInTheDocument();
      });
    });

    it("shows warning hint when WhatsApp reply window expires in less than 2 hours", async () => {
      const expiringSoonDate = new Date(Date.now() + 1000 * 60 * 90).toISOString(); // 1.5 hours remaining

      vi.mocked(whatsappConversationsApiModule.getWhatsAppConversationMessages).mockResolvedValue({
        conversation: {
          conversationKey: "wa_key_001",
          phone: "+20 10****5678",
          windowOpen: true,
          windowExpiresAt: expiringSoonDate,
          customerName: "Mahmoud Hassan",
        },
        messages: {
          data: [
            {
              id: "m_soon",
              direction: "INBOUND",
              messageType: "text",
              body: "رسالة حديثة",
              status: "RECEIVED",
              createdAt: new Date().toISOString(),
            },
          ],
          meta: { limit: 10, hasMore: false, nextCursor: null },
        },
      });

      render(
        <MemoryRouter>
          <ConversationsPage />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole("button", { name: /WhatsApp/i, hidden: true }));

      await waitFor(() => {
        expect(screen.getByText("تنبيه: ستنتهي نافذة الرد المتاحة خلال أقل من ساعتين.")).toBeInTheDocument();
      });
    });

    it("handles WhatsApp error status 400 with backend message", async () => {
      const axiosError = {
        isAxiosError: true,
        response: {
          status: 400,
          data: { message: "Reply window has expired" },
        },
      };

      vi.mocked(whatsappConversationsApiModule.sendWhatsAppConversationMessage).mockRejectedValueOnce(axiosError);

      render(
        <MemoryRouter>
          <ConversationsPage />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole("button", { name: /WhatsApp/i, hidden: true }));

      await waitFor(() => {
        expect(screen.getByText("أين موقع المحل؟")).toBeInTheDocument();
      });

      const textarea = screen.getByPlaceholderText("اكتب ردك عبر واتساب...");
      const sendBtn = screen.getByRole("button", { name: /إرسال الرد/i, hidden: true });
      fireEvent.change(textarea, { target: { value: "محاولة رد" } });
      await waitFor(() => expect(sendBtn).toBeEnabled());

      fireEvent.click(sendBtn);

      await waitFor(() => {
        expect(mockShowError).toHaveBeenCalledWith("Reply window has expired");
        expect(textarea).toHaveValue("محاولة رد");
      });
    });

    it("handles WhatsApp error status 429 with rate limit message", async () => {
      vi.mocked(whatsappConversationsApiModule.sendWhatsAppConversationMessage).mockRejectedValueOnce({
        isAxiosError: true,
        response: { status: 429, data: {} },
      });

      render(
        <MemoryRouter>
          <ConversationsPage />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole("button", { name: /WhatsApp/i, hidden: true }));

      await waitFor(() => {
        expect(screen.getByText("أين موقع المحل؟")).toBeInTheDocument();
      });

      const textarea = screen.getByPlaceholderText("اكتب ردك عبر واتساب...");
      const sendBtn = screen.getByRole("button", { name: /إرسال الرد/i, hidden: true });
      fireEvent.change(textarea, { target: { value: "تجربة خطأ 429" } });
      await waitFor(() => expect(sendBtn).toBeEnabled());

      fireEvent.click(sendBtn);

      await waitFor(() => {
        expect(mockShowError).toHaveBeenCalledWith(
          "تم تجاوز حد إرسال الرسائل عبر واتساب، يرجى الانتظار والمحاولة لاحقاً.",
        );
        expect(textarea).toHaveValue("تجربة خطأ 429");
      });
    });

    it("handles WhatsApp error status 502 with token renewal message", async () => {
      vi.mocked(whatsappConversationsApiModule.sendWhatsAppConversationMessage).mockRejectedValueOnce({
        isAxiosError: true,
        response: { status: 502, data: {} },
      });

      render(
        <MemoryRouter>
          <ConversationsPage />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole("button", { name: /WhatsApp/i, hidden: true }));

      await waitFor(() => {
        expect(screen.getByText("أين موقع المحل؟")).toBeInTheDocument();
      });

      const textarea = screen.getByPlaceholderText("اكتب ردك عبر واتساب...");
      const sendBtn = screen.getByRole("button", { name: /إرسال الرد/i, hidden: true });
      fireEvent.change(textarea, { target: { value: "تجربة خطأ 502" } });
      await waitFor(() => expect(sendBtn).toBeEnabled());

      fireEvent.click(sendBtn);

      await waitFor(() => {
        expect(mockShowError).toHaveBeenCalledWith("تعذر الاتصال بخدمة واتساب أو انتهت صلاحية رمز الوصول.");
        expect(textarea).toHaveValue("تجربة خطأ 502");
      });
    });

    it("handles WhatsApp error status 503 with service not configured message", async () => {
      vi.mocked(whatsappConversationsApiModule.sendWhatsAppConversationMessage).mockRejectedValueOnce({
        isAxiosError: true,
        response: { status: 503, data: {} },
      });

      render(
        <MemoryRouter>
          <ConversationsPage />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole("button", { name: /WhatsApp/i, hidden: true }));

      await waitFor(() => {
        expect(screen.getByText("أين موقع المحل؟")).toBeInTheDocument();
      });

      const textarea = screen.getByPlaceholderText("اكتب ردك عبر واتساب...");
      const sendBtn = screen.getByRole("button", { name: /إرسال الرد/i, hidden: true });
      fireEvent.change(textarea, { target: { value: "تجربة خطأ 503" } });
      await waitFor(() => expect(sendBtn).toBeEnabled());

      fireEvent.click(sendBtn);

      await waitFor(() => {
        expect(mockShowError).toHaveBeenCalledWith("خدمة واتساب غير مهيأة بعد.");
        expect(textarea).toHaveValue("تجربة خطأ 503");
      });
    });

    it("disables reply box and shows permission notice when user lacks conversations.reply permission", async () => {
      (RoleContextModule.useRole as ReturnType<typeof vi.fn>).mockReturnValue({
        currentRole: "viewer",
        role: "viewer",
        hasPermission: vi.fn(() => false),
        isLoadingUser: false,
      });

      render(
        <MemoryRouter>
          <ConversationsPage />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole("button", { name: /WhatsApp/i, hidden: true }));

      await waitFor(() => {
        expect(
          screen.getByText("عرض فقط: ليس لديك صلاحية الرد على الرسائل (تتطلب صلاحية conversations.reply)."),
        ).toBeInTheDocument();
      });

      const textarea = screen.getByPlaceholderText("الرد المباشر غير متاح لحسابك...");
      expect(textarea).toBeDisabled();
    });
  });
});
