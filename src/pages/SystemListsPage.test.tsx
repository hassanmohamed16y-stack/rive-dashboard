import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import SystemListsPage from "./SystemListsPage";
import * as systemListsApi from "../api/systemListsApi";
import { ToastProvider } from "../components/Toast";

vi.mock("../context/RoleContext", () => ({
  useRole: () => ({ hasPermission: () => true }),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, defaultValue?: string) => {
      const translations: Record<string, string> = {
        "systemLists.title": "إدارة القوائم",
        "systemLists.subtitle": "التحكم في الأقسام والتصنيفات من غير الحاجة لتعديل الكود",
        "systemLists.addItem": "+ إضافة عنصر جديد",
        "systemLists.editItem": "تعديل العنصر",
        "systemLists.colLabelAr": "الاسم بالعربية",
        "systemLists.colLabelEn": "الاسم بالإنجليزية",
        "systemLists.colKey": "المفتاح (Slug)",
        "systemLists.colSortOrder": "ترتيب العرض",
        "systemLists.colStatus": "الحالة",
        "systemLists.colActions": "الإجراءات",
        "systemLists.edit": "تعديل",
        "systemLists.deactivate": "تعطيل",
        "systemLists.active": "نشط",
        "systemLists.inactive": "غير نشط",
        "systemLists.noItems": "لا توجد عناصر في هذه القائمة",
        "systemLists.noTypes": "لا توجد أنواع قوائم متاحة حالياً",
        "systemLists.deactivateConfirmTitle": "تأكيد تعطيل العنصر",
        "systemLists.deactivateConfirmMessage": "هل أنت أصلًا متاكد من تعطيل هذا العنصر؟",
        "systemLists.keyLabel": "المفتاح البرمجي (Slug / Key)",
        "systemLists.labelArLabel": "الاسم بالعربية (labelAr)",
        "systemLists.labelEnLabel": "الاسم بالإنجليزية (labelEn - اختياري)",
        "systemLists.sortOrderLabel": "ترتيب الظهور",
        "systemLists.keyPlaceholder": "electronics",
        "systemLists.labelArPlaceholder": "إلكترونيات",
        "systemLists.labelEnPlaceholder": "Electronics",
        "systemLists.accessDeniedTitle": "عذراً، لا تملك الصلاحيات الكافية",
        "systemLists.accessDeniedDesc":
          "تتطلب هذه الصفحة صلاحية إدارة القوائم (lists.view). يرجى التواصل مع المسؤول للحصول على الوصول.",
        "systemLists.createSuccess": "تم إضافة العنصر بنجاح",
        "systemLists.updateSuccess": "تم تحديث بيانات العنصر بنجاح",
        "systemLists.deactivateSuccess": "تم تعطيل العنصر بنجاح",
        "common.cancel": "إلغاء",
        "common.save": "حفظ",
        "common.error": "حدث خطأ غير متوقع",
      };
      return translations[key] || defaultValue || key;
    },
    i18n: { language: "ar", changeLanguage: vi.fn() },
  }),
}));

const mockListTypes = [
  { key: "categories", nameAr: "أقسام المنتجات", descriptionAr: "أقسام متجر ريف الرئيسية" },
  { key: "tags", nameAr: "تصنيفات المنتجات", descriptionAr: "وسوم المنتجات والأنماط" },
];

const mockItems = [
  { id: "1", key: "jewelry", labelAr: "مجوهرات", labelEn: "Jewelry", sortOrder: 1, isActive: true },
  { id: "2", key: "perfumes", labelAr: "عطور", labelEn: "Perfumes", sortOrder: 2, isActive: true },
];

const renderComponent = () =>
  render(
    <ToastProvider>
      <SystemListsPage />
    </ToastProvider>,
  );

describe("SystemListsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders list types and fetches items for default selected type", async () => {
    vi.spyOn(systemListsApi, "getSystemListTypes").mockResolvedValue(mockListTypes);
    vi.spyOn(systemListsApi, "getSystemListItems").mockResolvedValue(mockItems);

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("إدارة القوائم")).toBeInTheDocument();
      expect(screen.getByText("أقسام المنتجات")).toBeInTheDocument();
      expect(screen.getByText("تصنيفات المنتجات")).toBeInTheDocument();
      expect(screen.getByText("مجوهرات")).toBeInTheDocument();
      expect(screen.getByText("عطور")).toBeInTheDocument();
    });
  });

  it("opens add modal, auto-generates slug, and submits new item", async () => {
    vi.spyOn(systemListsApi, "getSystemListTypes").mockResolvedValue(mockListTypes);
    vi.spyOn(systemListsApi, "getSystemListItems").mockResolvedValue(mockItems);

    const createSpy = vi.spyOn(systemListsApi, "createSystemListItem").mockResolvedValue({
      id: "3",
      key: "watches",
      labelAr: "ساعات",
      labelEn: "Watches",
      sortOrder: 3,
      isActive: true,
    });

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("مجوهرات")).toBeInTheDocument();
    });

    const addBtn = screen.getByRole("button", { name: /\+ إضافة عنصر جديد/i });
    expect(addBtn).not.toBeDisabled();

    fireEvent.click(addBtn);

    expect(await screen.findByRole("heading", { level: 3, name: /\+ إضافة عنصر جديد/i })).toBeInTheDocument();

    const labelArInput = screen.getByPlaceholderText("إلكترونيات");
    fireEvent.change(labelArInput, { target: { value: "ساعات" } });

    const keyInput = screen.getByPlaceholderText("electronics");
    expect((keyInput as HTMLInputElement).value).toBe("ساعات");

    const submitBtn = screen.getByRole("button", { name: "حفظ" });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith("categories", {
        key: "ساعات",
        labelAr: "ساعات",
        labelEn: undefined,
        sortOrder: 3,
      });
    });
  });

  it("shows duplicate key or backend error in modal when create fails", async () => {
    vi.spyOn(systemListsApi, "getSystemListTypes").mockResolvedValue(mockListTypes);
    vi.spyOn(systemListsApi, "getSystemListItems").mockResolvedValue(mockItems);
    vi.spyOn(systemListsApi, "createSystemListItem").mockRejectedValue(
      new Error("المفتاح (jewelry) مكرر بالفعل في النظام"),
    );

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("مجوهرات")).toBeInTheDocument();
    });

    const addBtn = screen.getByRole("button", { name: /\+ إضافة عنصر جديد/i });
    expect(addBtn).not.toBeDisabled();

    fireEvent.click(addBtn);

    expect(await screen.findByRole("heading", { level: 3, name: /\+ إضافة عنصر جديد/i })).toBeInTheDocument();

    const labelArInput = screen.getByPlaceholderText("إلكترونيات");
    fireEvent.change(labelArInput, {
      target: { value: "مجوهرات" },
    });

    const submitBtn = screen.getByRole("button", { name: "حفظ" });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getAllByText("المفتاح (jewelry) مكرر بالفعل في النظام").length).toBeGreaterThan(0);
    });
  });

  it("handles deactivate action with confirmation modal", async () => {
    vi.spyOn(systemListsApi, "getSystemListTypes").mockResolvedValue(mockListTypes);
    vi.spyOn(systemListsApi, "getSystemListItems").mockResolvedValue(mockItems);
    const deactivateSpy = vi.spyOn(systemListsApi, "deactivateSystemListItem").mockResolvedValue({
      id: "1",
      key: "jewelry",
      labelAr: "مجوهرات",
      isActive: false,
    });

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("مجوهرات")).toBeInTheDocument();
    });

    const deactivateButtons = screen.getAllByTitle("تعطيل");
    fireEvent.click(deactivateButtons[0]);

    expect(screen.getByText("تأكيد تعطيل العنصر")).toBeInTheDocument();

    const confirmButton = screen.getByRole("button", { name: "تعطيل" });
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(deactivateSpy).toHaveBeenCalledWith("1");
    });
  });

  it("displays access denied message when user lacks permission", async () => {
    vi.spyOn(systemListsApi, "getSystemListTypes").mockRejectedValue(
      new Error("غير مصرح لك بهذا الإجراء (lists.view)"),
    );

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("عذراً، لا تملك الصلاحيات الكافية")).toBeInTheDocument();
      expect(
        screen.getByText(
          "تتطلب هذه الصفحة صلاحية إدارة القوائم (lists.view). يرجى التواصل مع المسؤول للحصول على الوصول.",
        ),
      ).toBeInTheDocument();
    });
  });
});

describe("P3-9 P2d-19 list item key is read-only on edit", () => {
  it("the key input is disabled when editing an existing item", async () => {
    vi.spyOn(systemListsApi, "getSystemListTypes").mockResolvedValue(mockListTypes);
    vi.spyOn(systemListsApi, "getSystemListItems").mockResolvedValue(mockItems);
    renderComponent();
    await waitFor(() => expect(screen.getByText("مجوهرات")).toBeInTheDocument());
    fireEvent.click(screen.getAllByRole("button", { name: /تعديل/ })[0]);
    const keyInput = (await screen.findByPlaceholderText("electronics")) as HTMLInputElement;
    expect(keyInput.value).toBe("jewelry");
    expect(keyInput.disabled).toBe(true);
  });
});
