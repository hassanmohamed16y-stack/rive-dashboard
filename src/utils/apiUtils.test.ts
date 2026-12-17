import { describe, it, expect } from "vitest";
import { getApiErrorMessage } from "./apiUtils";
import { AxiosError, AxiosHeaders } from "axios";

function createAxiosError(status?: number, data?: unknown, message?: string, url?: string): AxiosError {
  const error = new AxiosError(message || "Request failed");
  if (url) {
    error.config = {
      headers: new AxiosHeaders(),
      url,
    };
  }
  if (status !== undefined) {
    error.response = {
      data,
      status,
      statusText: "Error",
      headers: {},
      config: error.config || { headers: new AxiosHeaders() },
    };
  }
  return error;
}

describe("apiUtils - getApiErrorMessage", () => {
  it("translates common English server messages", () => {
    const cases: Array<[string, string]> = [
      ["Shipping zone abc was not found", "العنصر ده مش موجود، ممكن يكون اتحذف. حدّث الصفحة وجرب تاني."],
      ["Role with name 'x' already exists", "فيه عنصر بنفس البيانات دي موجود قبل كده."],
      ["Coupon has expired", "الكوبون ده منتهي."],
      ["Current password is incorrect", "كلمة السر الحالية غلط."],
      ["Admins or staff accounts cannot be blocked or deleted", "مينفعش تحظر أو تحذف حساب أدمن أو موظف."],
      ["endsAt must be after startsAt", "تاريخ النهاية لازم يكون بعد تاريخ البداية."],
    ];
    for (const [server, arabic] of cases) {
      expect(getApiErrorMessage(createAxiosError(400, { message: server }))).toBe(arabic);
    }
  });

  it("keeps messages it does not recognise as they are", () => {
    const err = createAxiosError(400, { message: "اسم المستخدم مطلوب" });
    expect(getApiErrorMessage(err)).toBe("اسم المستخدم مطلوب");
  });

  it("says the server is down for 502/503/504 with no message body", () => {
    for (const status of [502, 503, 504]) {
      expect(getApiErrorMessage(createAxiosError(status, ""))).toBe("السيرفر مش بيرد دلوقتي. استنى شوية وجرب تاني.");
    }
  });

  it("keeps the server text for a 503 that explains itself (e.g. maintenance)", () => {
    expect(getApiErrorMessage(createAxiosError(503, { message: "المتجر تحت الصيانة" }))).toBe("المتجر تحت الصيانة");
  });

  it("shows a plain Arabic message for 429 instead of the server text", () => {
    const err = createAxiosError(429, { message: "ThrottlerException: Too Many Requests" });
    expect(getApiErrorMessage(err)).toBe("الطلبات كترت في وقت قصير. استنى دقيقة وجرب تاني.");
  });

  it("extracts string message from response data", () => {
    const err = createAxiosError(400, { message: "اسم المستخدم مطلوب" });
    expect(getApiErrorMessage(err)).toBe("اسم المستخدم مطلوب");
  });

  it("handles array message from NestJS class-validator", () => {
    const err = createAxiosError(400, { message: ["email must be valid", "password too short"] });
    expect(getApiErrorMessage(err)).toBe("بيانات غير صالحة: email must be valid");
  });

  it("translates duplicate email error message to Arabic", () => {
    const err = createAxiosError(400, { message: "Email already exists" });
    expect(getApiErrorMessage(err)).toBe("هذا البريد الإلكتروني مستخدم بالفعل");
  });

  it('does NOT turn "property emailSubject should not exist" into email-in-use message', () => {
    const err = createAxiosError(400, { message: "property emailSubject should not exist" });
    expect(getApiErrorMessage(err)).toBe("بيانات غير صالحة: property emailSubject should not exist");
  });

  it("translates 409 status code on user creation endpoint to duplicate email Arabic message when message body is missing", () => {
    const err = createAxiosError(409, {}, undefined, "/api/v1/admin/users");
    expect(getApiErrorMessage(err)).toBe("هذا البريد الإلكتروني مستخدم بالفعل");
  });

  it("returns generic 409 translation outside user creation contexts when message body is missing", () => {
    const err = createAxiosError(409, {}, undefined, "/api/v1/admin/coupons");
    expect(getApiErrorMessage(err)).toBe("هذا العنصر موجود بالفعل");
  });

  it("handles 403 forbidden error", () => {
    const err = createAxiosError(403, {});
    expect(getApiErrorMessage(err)).toBe("غير مصرح لك بهذا الإجراء");
  });

  it("extracts detail field if message field is absent", () => {
    const err = createAxiosError(400, { detail: "الطلب غير مسموح" });
    expect(getApiErrorMessage(err)).toBe("الطلب غير مسموح");
  });

  it("extracts error field if message/detail fields are absent", () => {
    const err = createAxiosError(400, { error: "Bad Payload" });
    expect(getApiErrorMessage(err)).toBe("Bad Payload");
  });

  it("returns network error message when response is missing", () => {
    const err = createAxiosError();
    expect(getApiErrorMessage(err)).toBe("تعذر الاتصال بالخادم، يرجى التحقق من اتصال الشبكة");
  });

  it("returns standard Error message for non-axios Error", () => {
    const err = new Error("Custom JS Error");
    expect(getApiErrorMessage(err)).toBe("Custom JS Error");
  });

  it("returns fallback message for unknown error type", () => {
    expect(getApiErrorMessage(null, "حدث خطأ")).toBe("حدث خطأ");
  });
});
