import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import SendMessageModal from "../components/SendMessageModal";
import * as customersApi from "../api/customersApi";
import { ToastProvider } from "../components/Toast";

vi.mock("../api/customersApi");

describe("SendMessageModal Component", () => {
  const defaultProps = {
    isOpen: true,
    customerId: "cust-123",
    customerName: "أحمد محمود",
    customerEmail: "ahmed@example.com",
    onClose: vi.fn(),
    onSuccess: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders modal with subject, message inputs and character counters", () => {
    render(
      <ToastProvider>
        <SendMessageModal {...defaultProps} />
      </ToastProvider>,
    );

    expect(screen.getByText("إرسال رسالة مخصصة للعميل")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("موضوع الرسالة...")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("اكتب تفاصيل الرسالة...")).toBeInTheDocument();
    expect(screen.getByText("0/150")).toBeInTheDocument();
    expect(screen.getByText("0/5000")).toBeInTheDocument();
  });

  it("disables submit button when subject or message is empty", () => {
    render(
      <ToastProvider>
        <SendMessageModal {...defaultProps} />
      </ToastProvider>,
    );

    const submitBtn = screen.getByRole("button", { name: /إرسال البريد الإلكتروني/i });
    expect(submitBtn).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText("موضوع الرسالة..."), {
      target: { value: "موضوع التجربة" },
    });
    expect(submitBtn).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText("اكتب تفاصيل الرسالة..."), {
      target: { value: "تفاصيل الرسالة المرسلة" },
    });
    expect(submitBtn).not.toBeDisabled();
  });

  it("submits form successfully and closes modal", async () => {
    vi.mocked(customersApi.sendCustomerEmail).mockResolvedValueOnce({ success: true });

    render(
      <ToastProvider>
        <SendMessageModal {...defaultProps} />
      </ToastProvider>,
    );

    fireEvent.change(screen.getByPlaceholderText("موضوع الرسالة..."), {
      target: { value: "تحديث الطلب" },
    });
    fireEvent.change(screen.getByPlaceholderText("اكتب تفاصيل الرسالة..."), {
      target: { value: "تم تجهيز طلبك وسيتم شحنه قريباً" },
    });

    const submitBtn = screen.getByRole("button", { name: /إرسال البريد الإلكتروني/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(customersApi.sendCustomerEmail).toHaveBeenCalledWith("cust-123", {
        subject: "تحديث الطلب",
        message: "تم تجهيز طلبك وسيتم شحنه قريباً",
      });
      expect(defaultProps.onSuccess).toHaveBeenCalled();
      expect(defaultProps.onClose).toHaveBeenCalled();
    });
  });

  it("displays friendly message on 503 service unavailable error", async () => {
    const error503 = {
      response: {
        status: 503,
        data: { message: "Service Unavailable" },
      },
    };
    vi.mocked(customersApi.sendCustomerEmail).mockRejectedValueOnce(error503);

    render(
      <ToastProvider>
        <SendMessageModal {...defaultProps} />
      </ToastProvider>,
    );

    fireEvent.change(screen.getByPlaceholderText("موضوع الرسالة..."), {
      target: { value: "عنوان الرسالة" },
    });
    fireEvent.change(screen.getByPlaceholderText("اكتب تفاصيل الرسالة..."), {
      target: { value: "محتوى الرسالة" },
    });

    const submitBtn = screen.getByRole("button", { name: /إرسال البريد الإلكتروني/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText("خدمة البريد الإلكتروني غير مهيأة حالياً على الخادم.")).toBeInTheDocument();
    });

    expect(screen.getByPlaceholderText("موضوع الرسالة...")).toHaveValue("عنوان الرسالة");
  });

  it("displays friendly message on 502 bad gateway error", async () => {
    const error502 = {
      response: {
        status: 502,
        data: { message: "Bad Gateway" },
      },
    };
    vi.mocked(customersApi.sendCustomerEmail).mockRejectedValueOnce(error502);

    render(
      <ToastProvider>
        <SendMessageModal {...defaultProps} />
      </ToastProvider>,
    );

    fireEvent.change(screen.getByPlaceholderText("موضوع الرسالة..."), {
      target: { value: "عنوان الرسالة" },
    });
    fireEvent.change(screen.getByPlaceholderText("اكتب تفاصيل الرسالة..."), {
      target: { value: "محتوى الرسالة" },
    });

    const submitBtn = screen.getByRole("button", { name: /إرسال البريد الإلكتروني/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText("فشل مزود خدمة البريد الإلكتروني في تسليم الرسالة.")).toBeInTheDocument();
    });
  });

  it("shows whatsapp warning note when switching channels", () => {
    render(
      <ToastProvider>
        <SendMessageModal {...defaultProps} />
      </ToastProvider>,
    );

    const whatsappTab = screen.getByText(/واتساب/i);
    fireEvent.click(whatsappTab);

    expect(screen.getByText("قناة الواتساب غير مدعومة حالياً.")).toBeInTheDocument();
  });
});
