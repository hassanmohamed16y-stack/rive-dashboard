import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { MessageTemplatesPage } from "./MessageTemplatesPage";
import { RoleProvider } from "../context/RoleContext";
import { ToastProvider } from "../components/Toast";
import * as messageTemplatesApi from "../api/messageTemplatesApi";
import { signInAs } from "../test/session";

vi.mock("../api/messageTemplatesApi");

const renderWithProviders = (ui: React.ReactElement) => {
  return render(
    <RoleProvider>
      <ToastProvider>{ui}</ToastProvider>
    </RoleProvider>,
  );
};

describe("MessageTemplatesPage", () => {
  beforeEach(() => {
    signInAs(); // Phase 4D: the server profile decides (full_admin here)
    vi.clearAllMocks();
  });

  it("renders templates list when role is full_admin", async () => {
    vi.spyOn(messageTemplatesApi, "getMessageTemplates").mockResolvedValueOnce({
      templates: [
        {
          id: "1",
          key: "order_confirmed",
          label: "تأكيد الطلب",
          channel: "email",
          subject: "تم تأكيد طلبك",
          bodyAr: "مرحباً {{customerName}}",
          isActive: true,
        },
      ],
      isFallback: false,
    });

    renderWithProviders(<MessageTemplatesPage />);

    await waitFor(() => {
      expect(screen.getByText("تأكيد الطلب")).toBeInTheDocument();
      expect(screen.getByText("مرحباً {{customerName}}")).toBeInTheDocument();
    });
  });

  it("opens edit modal and saves template with bodyAr", async () => {
    vi.spyOn(messageTemplatesApi, "getMessageTemplates").mockResolvedValueOnce({
      templates: [
        {
          id: "tpl-1",
          key: "order_shipped",
          label: "شحن الطلب",
          channel: "email",
          subject: "تم شحن طلبك",
          bodyAr: "تم شحن الطلب رقم {{orderNumber}}",
          isActive: true,
        },
      ],
      isFallback: false,
    });

    vi.spyOn(messageTemplatesApi, "updateMessageTemplate").mockResolvedValueOnce({
      id: "tpl-1",
      key: "order_shipped",
      label: "شحن الطلب",
      channel: "email",
      subject: "تم شحن طلبك المعدل",
      bodyAr: "نص شحن جديد",
      isActive: true,
    });

    renderWithProviders(<MessageTemplatesPage />);

    await waitFor(() => {
      expect(screen.getByText("شحن الطلب")).toBeInTheDocument();
    });

    const editBtn = screen.getByRole("button", { name: /تعديل القالب/i });
    fireEvent.click(editBtn);

    expect(screen.getByText("تعديل قالب: شحن الطلب")).toBeInTheDocument();

    const bodyTextarea = screen.getByPlaceholderText("أدخل نص الرسالة واستخدم المتغيرات أعلاه...");
    fireEvent.change(bodyTextarea, { target: { value: "نص شحن جديد" } });

    const saveBtn = screen.getByRole("button", { name: /حفظ التعديلات/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(messageTemplatesApi.updateMessageTemplate).toHaveBeenCalledWith("tpl-1", {
        subject: "تم شحن طلبك",
        bodyAr: "نص شحن جديد",
        isActive: true,
      });
    });
  });
});
