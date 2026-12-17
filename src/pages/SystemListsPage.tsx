import React, { useState, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { ListFilter, Plus, Edit2, PowerOff, AlertTriangle, RefreshCw, ShieldAlert, Power, Trash2 } from "lucide-react";
import { Table, type Column } from "../components/Table";
import StatusBadge from "../components/StatusBadge";
import ConfirmationModal from "../components/ConfirmationModal";
import LoadingSpinner from "../components/LoadingSpinner";
import { useToast } from "../components/Toast";
import {
  getSystemListTypes,
  getSystemListItems,
  createSystemListItem,
  updateSystemListItem,
  deactivateSystemListItem,
  deleteSystemListItem,
  activateSystemListItem,
  type SystemListType,
  type SystemListItem,
} from "../api/systemListsApi";
import { tr } from "../i18n/tr";
import { useRole } from "../context/RoleContext";

/**
 * توليد مفتاح تلقائي (Slug) من الاسم العربي أو الإنجليزي
 */
function generateSlug(text: string): string {
  if (!text) return "";
  return text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^\w\u0600-\u06FF-]/g, "");
}

export const SystemListsPage: React.FC = () => {
  const { hasPermission } = useRole();
  const { t } = useTranslation();
  const { showSuccess, showError } = useToast();

  const [listTypes, setListTypes] = useState<SystemListType[]>([]);
  const [selectedTypeKey, setSelectedTypeKey] = useState<string>("");
  const [items, setItems] = useState<SystemListItem[]>([]);

  const [isLoadingTypes, setIsLoadingTypes] = useState<boolean>(true);
  const [isLoadingItems, setIsLoadingItems] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const [accessDeniedMessage, setAccessDeniedMessage] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<SystemListItem | null>(null);
  const [formKey, setFormKey] = useState<string>("");
  const [formLabelAr, setFormLabelAr] = useState<string>("");
  const [formLabelEn, setFormLabelEn] = useState<string>("");
  const [formSortOrder, setFormSortOrder] = useState<number>(0);
  const [isKeyManuallyEdited, setIsKeyManuallyEdited] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Deactivate Confirmation Modal
  const [itemToDeactivate, setItemToDeactivate] = useState<SystemListItem | null>(null);
  const [isDeactivating, setIsDeactivating] = useState<boolean>(false);
  const [itemToDelete, setItemToDelete] = useState<SystemListItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // جلب قائمة الأنواع عند فتح الصفحة
  const fetchListTypes = useCallback(async () => {
    setIsLoadingTypes(true);
    setAccessDeniedMessage(null);
    setPageError(null);
    try {
      const types = await getSystemListTypes();
      setListTypes(types);
      setSelectedTypeKey((prevKey) => {
        if (!prevKey && types.length > 0) {
          return types[0]?.key || "";
        }
        return prevKey;
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      if (
        msg.includes("403") ||
        msg.includes("غير مصرح") ||
        msg.toLowerCase().includes("not authorized") ||
        msg.includes("permission") ||
        msg.includes("lists.") ||
        msg.includes("Forbidden")
      ) {
        setAccessDeniedMessage(
          String(t("systemLists.accessDeniedDesc", "تتطلب هذه الصفحة صلاحية إدارة القوائم (lists.view).")),
        );
      } else {
        setPageError(msg || String(t("common.error", "حدث خطأ غير متوقع")));
      }
    } finally {
      setIsLoadingTypes(false);
    }
  }, [t]);

  useEffect(() => {
    fetchListTypes();
  }, [fetchListTypes]);

  // جلب عناصر القائمة المحددة
  const fetchListItems = useCallback(
    async (typeKey: string) => {
      if (!typeKey) return;
      setIsLoadingItems(true);
      setPageError(null);
      try {
        const data = await getSystemListItems(typeKey, true);
        setItems(data);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "";
        if (
          msg.includes("403") ||
          msg.includes("غير مصرح") ||
          msg.toLowerCase().includes("not authorized") ||
          msg.includes("permission") ||
          msg.includes("lists.") ||
          msg.includes("Forbidden")
        ) {
          setAccessDeniedMessage(
            String(t("systemLists.accessDeniedDesc", "تتطلب هذه الصفحة صلاحية إدارة القوائم (lists.view).")),
          );
        } else {
          setPageError(msg || String(t("common.error", "حدث خطأ غير متوقع")));
        }
      } finally {
        setIsLoadingItems(false);
      }
    },
    [t],
  );

  useEffect(() => {
    if (selectedTypeKey) {
      fetchListItems(selectedTypeKey);
    }
  }, [selectedTypeKey, fetchListItems]);

  // فتح نموذج الإضافة
  const handleOpenAddModal = () => {
    setEditingItem(null);
    setFormKey("");
    setFormLabelAr("");
    setFormLabelEn("");
    setFormSortOrder(items.length + 1);
    setIsKeyManuallyEdited(false);
    setModalError(null);
    setIsModalOpen(true);
  };

  // فتح نموذج التعديل
  const handleOpenEditModal = (item: SystemListItem) => {
    setEditingItem(item);
    setFormKey(item?.key || ((item as Record<string, unknown>)?.value as string) || "");
    setFormLabelAr(item?.labelAr || ((item as Record<string, unknown>)?.label as string) || "");
    setFormLabelEn(item?.labelEn || "");
    setFormSortOrder(item?.sortOrder ?? 0);
    setIsKeyManuallyEdited(true);
    setModalError(null);
    setIsModalOpen(true);
  };

  // تغيير الاسم العربي والإنشاء التلقائي للمفتاح إذا لم يُعدل يدوياً
  const handleLabelArChange = (value: string) => {
    setFormLabelAr(value);
    if (!editingItem && !isKeyManuallyEdited) {
      setFormKey(generateSlug(value));
    }
  };

  // حفظ النموذج (إضافة أو تعديل)
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formLabelAr.trim()) {
      setModalError(tr("auto.319df48f"));
      return;
    }
    if (!formKey.trim()) {
      setModalError(tr("auto.f06ca920"));
      return;
    }

    setIsSubmitting(true);
    setModalError(null);

    try {
      if (editingItem) {
        const updated = await updateSystemListItem(editingItem.id, {
          key: formKey.trim(),
          labelAr: formLabelAr.trim(),
          labelEn: formLabelEn.trim() || undefined,
          sortOrder: Number(formSortOrder) || 0,
        });
        showSuccess(String(t("systemLists.updateSuccess", "تم تحديث بيانات العنصر بنجاح")));
        setIsModalOpen(false);
        setItems((prev) => prev.map((it) => (it.id === editingItem.id ? { ...it, ...updated } : it)));
        fetchListItems(selectedTypeKey);
      } else {
        const newItem = await createSystemListItem(selectedTypeKey, {
          key: formKey.trim(),
          labelAr: formLabelAr.trim(),
          labelEn: formLabelEn.trim() || undefined,
          sortOrder: Number(formSortOrder) || 0,
        });
        showSuccess(String(t("systemLists.createSuccess", "تم إضافة العنصر بنجاح")));
        setIsModalOpen(false);
        setItems((prev) => [...prev, newItem]);
        fetchListItems(selectedTypeKey);
      }
    } catch (err: unknown) {
      const serverMsg = err instanceof Error ? err.message : String(t("common.error", "حدث خطأ غير متوقع"));
      setModalError(serverMsg);
      showError(serverMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // تأكيد التعطيل
  const handleDeactivate = async () => {
    if (!itemToDeactivate) return;
    setIsDeactivating(true);
    try {
      await deactivateSystemListItem(itemToDeactivate.id);
      showSuccess(String(t("systemLists.deactivateSuccess", "تم تعطيل العنصر بنجاح")));
      setItems((prev) => prev.map((it) => (it.id === itemToDeactivate.id ? { ...it, isActive: false } : it)));
      setItemToDeactivate(null);
      fetchListItems(selectedTypeKey);
    } catch (err: unknown) {
      const serverMsg = err instanceof Error ? err.message : String(t("common.error", "حدث خطأ غير متوقع"));
      showError(serverMsg);
    } finally {
      setIsDeactivating(false);
    }
  };

  // الحذف النهائي
  const handleDelete = async () => {
    if (!itemToDelete) return;
    setIsDeleting(true);
    try {
      await deleteSystemListItem(itemToDelete.id);
      showSuccess(String(t("systemLists.deleteSuccess", "تم حذف العنصر نهائيًا")));
      setItems((prev) => prev.filter((it) => it.id !== itemToDelete.id));
      setItemToDelete(null);
      fetchListItems(selectedTypeKey);
    } catch (err: unknown) {
      showError(err instanceof Error ? err.message : String(t("common.error", "حدث خطأ غير متوقع")));
    } finally {
      setIsDeleting(false);
    }
  };

  // إعادة التفعيل
  const handleActivate = async (item: SystemListItem) => {
    try {
      const updated = await activateSystemListItem(item.id);
      showSuccess(tr("auto.71bc7482"));
      setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, ...updated, isActive: true } : it)));
      fetchListItems(selectedTypeKey);
    } catch (err: unknown) {
      const serverMsg = err instanceof Error ? err.message : String(t("common.error", "حدث خطأ غير متوقع"));
      showError(serverMsg);
    }
  };

  // تعريف أعمدة الجدول
  const columns: Column<SystemListItem>[] = [
    {
      key: "labelAr",
      header: String(t("systemLists.colLabelAr", "الاسم بالعربية")),
      render: (item) => (
        <span className="font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">
          {item?.labelAr || (item as Record<string, string>)?.label || "—"}
        </span>
      ),
    },
    {
      key: "labelEn",
      header: String(t("systemLists.colLabelEn", "الاسم بالإنجليزية")),
      render: (item) => (
        <span className="text-[#786556] dark:text-[#B3A294] font-mono text-xs">{item?.labelEn || "—"}</span>
      ),
    },
    {
      key: "key",
      header: String(t("systemLists.colKey", "المفتاح (Slug)")),
      render: (item) => (
        <code className="bg-[#F5EBE1] dark:bg-[#342B23] text-[#A94438] dark:text-[#E8A598] px-2 py-0.5 rounded text-[11px] font-mono">
          {item?.key || (item as Record<string, string>)?.value || "—"}
        </code>
      ),
    },
    {
      key: "sortOrder",
      header: String(t("systemLists.colSortOrder", "ترتيب العرض")),
      render: (item) => (
        <span className="font-semibold text-xs text-[#5A3E2B] dark:text-[#E8DCD1]">{item?.sortOrder ?? 0}</span>
      ),
    },
    {
      key: "isActive",
      header: String(t("systemLists.colStatus", "الحالة")),
      render: (item) => {
        const isActive = item?.isActive !== false;
        return (
          <StatusBadge
            status={isActive ? tr("auto.41b05461") : tr("auto.cbc18737")}
            label={isActive ? String(t("systemLists.active", "نشط")) : String(t("systemLists.inactive", "غير نشط"))}
          />
        );
      },
    },
    {
      key: "actions",
      header: String(t("systemLists.colActions", "الإجراءات")),
      render: (item) => (
        <div className="flex items-center gap-2">
          {hasPermission("lists.edit") && (
            <button
              onClick={() => handleOpenEditModal(item)}
              className="p-1.5 rounded-lg border border-[#EFE5DC] dark:border-slate-700 hover:bg-[#F5EBE1] dark:hover:bg-[#342B23] text-[#5A3E2B] dark:text-[#F3EDE7] transition-colors"
              title={String(t("systemLists.edit", "تعديل"))}
            >
              <Edit2 className="w-4 h-4 text-[#C9A27E]" />
            </button>
          )}
          {hasPermission("lists.edit") && (
            <>
              {item?.isActive !== false ? (
                <button
                  onClick={() => setItemToDeactivate(item)}
                  className="p-1.5 rounded-lg border border-[#EFE5DC] dark:border-slate-700 hover:bg-[#A94438]/10 text-[#A94438] transition-colors"
                  title={String(t("systemLists.deactivate", "تعطيل"))}
                >
                  <PowerOff className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={() => handleActivate(item)}
                  className="p-1.5 rounded-lg border border-[#EFE5DC] dark:border-slate-700 hover:bg-[#2e7d32]/10 text-[#2e7d32] transition-colors"
                  title={tr("auto.c08b684f")}
                >
                  <Power className="w-4 h-4" />
                </button>
              )}
            </>
          )}
          {hasPermission("lists.delete") && (
            <button
              onClick={() => setItemToDelete(item)}
              className="p-1.5 rounded-lg border border-[#EFE5DC] dark:border-slate-700 hover:bg-[#A94438]/10 text-[#A94438] transition-colors"
              title={String(t("systemLists.delete", "حذف"))}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  // إذا كان المستخدم لا يملك الصلاحية المطلوبة
  if (accessDeniedMessage) {
    return (
      <div className="p-6">
        <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] p-8 border border-[#EFE5DC] dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] text-center max-w-2xl mx-auto space-y-4">
          <div className="w-16 h-16 rounded-full bg-[#A94438]/10 text-[#A94438] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h2 className="font-heading font-bold text-xl text-[#5A3E2B] dark:text-[#F3EDE7]">
            {String(t("systemLists.accessDeniedTitle", "عذراً، لا تملك الصلاحيات الكافية"))}
          </h2>
          <p className="text-sm text-[#786556] dark:text-[#B3A294] leading-relaxed">{accessDeniedMessage}</p>
        </div>
      </div>
    );
  }

  const selectedTypeObj = listTypes.find((t) => t.key === selectedTypeKey);

  return (
    <div className="space-y-6">
      {/* الهيدر الرئيسي */}
      <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] p-6 border border-[#EFE5DC]/60 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-r from-[#D9B99A] to-[#C9A27E] text-white flex items-center justify-center shadow-md">
            <ListFilter className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-heading text-2xl font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">
              {String(t("systemLists.title", "القوائم"))}
            </h1>
            <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-0.5">
              {String(t("systemLists.subtitle", "التحكم في الأقسام والتصنيفات من غير الحاجة لتعديل الكود"))}
            </p>
          </div>
        </div>

        {hasPermission("lists.create") && (
          <button
            onClick={handleOpenAddModal}
            disabled={!selectedTypeKey || isLoadingTypes}
            className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#D9B99A] to-[#C9A27E] text-white text-xs font-bold shadow-[0_4px_14px_rgba(201,162,126,0.35)] hover:brightness-105 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
            <span>{String(t("systemLists.addItem", "+ إضافة عنصر جديد"))}</span>
          </button>
        )}
      </div>

      {/* تنبيه الخطأ العام إن وجد */}
      {pageError && (
        <div className="bg-[#A94438]/10 border border-[#A94438]/30 rounded-2xl p-4 flex items-center justify-between text-xs text-[#A94438]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{pageError}</span>
          </div>
          <button
            onClick={() => {
              if (selectedTypeKey) fetchListItems(selectedTypeKey);
              else fetchListTypes();
            }}
            className="flex items-center gap-1 font-bold underline hover:opacity-80"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {tr("auto.2e47b5f2")}
          </button>
        </div>
      )}

      {/* جاري تحميل الأنواع */}
      {isLoadingTypes ? (
        <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] p-12 border border-[#EFE5DC]/60 dark:border-slate-800 text-center flex flex-col items-center justify-center">
          <LoadingSpinner />
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-3">{tr("auto.d12f85ac")}</p>
        </div>
      ) : listTypes.length === 0 ? (
        <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] p-12 border border-[#EFE5DC]/60 dark:border-slate-800 text-center text-sm text-[#786556] dark:text-[#B3A294]">
          {String(t("systemLists.noTypes", "لا توجد أنواع قوائم متاحة حالياً"))}
        </div>
      ) : (
        <>
          {/* محدد نوع القائمة (Tabs) */}
          <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
            {listTypes.map((type) => {
              const isSelected = type.key === selectedTypeKey;
              const typeLabel = type.nameAr || type.name || type.key;
              return (
                <button
                  key={type.key}
                  onClick={() => setSelectedTypeKey(type.key)}
                  className={`px-5 py-2.5 rounded-full text-xs font-bold whitespace-nowrap transition-all duration-200 ${
                    isSelected
                      ? "bg-[#5A3E2B] dark:bg-[#F3EDE7] text-[#FFF8F2] dark:text-[#1C1714] shadow-md"
                      : "bg-[#FFFBF7] dark:bg-[#27201B] text-[#786556] dark:text-[#B3A294] border border-[#EFE5DC] dark:border-slate-800 hover:bg-[#F5EBE1] dark:hover:bg-[#2E251F]"
                  }`}
                >
                  {typeLabel}
                </button>
              );
            })}
          </div>

          {/* وصف القائمة المختارة */}
          {selectedTypeObj && (selectedTypeObj.descriptionAr || selectedTypeObj.description) && (
            <div className="bg-[#F5EBE1]/50 dark:bg-[#2A221C]/60 px-4 py-2.5 rounded-2xl border border-[#EFE5DC] dark:border-slate-800/80 text-xs text-[#786556] dark:text-[#B3A294]">
              {selectedTypeObj.descriptionAr || selectedTypeObj.description}
            </div>
          )}

          {/* جدول العناصر */}
          <Table<SystemListItem>
            columns={columns}
            data={items}
            isLoading={isLoadingItems}
            emptyMessage={String(t("systemLists.noItems", "لا توجد عناصر في هذه القائمة"))}
            getItemId={(item) => String(item.id)}
          />
        </>
      )}

      {/* نافذة الإضافة/التعديل */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[28px] max-w-lg w-full p-6 border border-[#EFE5DC] dark:border-slate-800 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-[#EFE5DC] dark:border-slate-800 pb-4">
              <h3 className="font-heading font-bold text-lg text-[#5A3E2B] dark:text-[#F3EDE7]">
                {editingItem
                  ? String(t("systemLists.editItem", "تعديل العنصر"))
                  : String(t("systemLists.addItem", "+ إضافة عنصر جديد"))}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-[#786556] hover:text-[#5A3E2B] dark:hover:text-white transition-colors"
              >
                ✕
              </button>
            </div>

            {modalError && (
              <div className="bg-[#A94438]/10 border border-[#A94438]/30 rounded-xl p-3 text-xs text-[#A94438] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-[#5A3E2B] dark:text-[#E8DCD1] mb-1">
                  <span>{String(t("systemLists.labelArLabel", "الاسم بالعربية"))}</span>{" "}
                  <span className="text-[#A94438]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formLabelAr}
                  onChange={(e) => handleLabelArChange(e.target.value)}
                  placeholder={String(t("systemLists.labelArPlaceholder", "مثال: إلكترونيات"))}
                  className="w-full bg-[#FFF8F2] dark:bg-[#241E19] text-[#5A3E2B] dark:text-[#F3EDE7] border border-[#EFE5DC] dark:border-slate-700 rounded-xl px-3 py-2 focus:outline-none focus:border-[#C9A27E]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#5A3E2B] dark:text-[#E8DCD1] mb-1">
                  {String(t("systemLists.labelEnLabel", "الاسم بالإنجليزية"))}
                </label>
                <input
                  type="text"
                  value={formLabelEn}
                  onChange={(e) => setFormLabelEn(e.target.value)}
                  placeholder={String(t("systemLists.labelEnPlaceholder", "مثال: Electronics"))}
                  className="w-full bg-[#FFF8F2] dark:bg-[#241E19] text-[#5A3E2B] dark:text-[#F3EDE7] border border-[#EFE5DC] dark:border-slate-700 rounded-xl px-3 py-2 focus:outline-none focus:border-[#C9A27E]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#5A3E2B] dark:text-[#E8DCD1] mb-1">
                  <span>{String(t("systemLists.keyLabel", "المفتاح البرمجي (Key / Slug)"))}</span>{" "}
                  <span className="text-[#A94438]">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={!!editingItem}
                  value={formKey}
                  onChange={(e) => {
                    setFormKey(e.target.value);
                    setIsKeyManuallyEdited(true);
                  }}
                  placeholder={String(t("systemLists.keyPlaceholder", "مثال: electronics"))}
                  className="w-full bg-[#FFF8F2] dark:bg-[#241E19] text-[#5A3E2B] dark:text-[#F3EDE7] border border-[#EFE5DC] dark:border-slate-700 rounded-xl px-3 py-2 font-mono dir-ltr focus:outline-none focus:border-[#C9A27E]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#5A3E2B] dark:text-[#E8DCD1] mb-1">
                  {String(t("systemLists.sortOrderLabel", "ترتيب الظهور"))}
                </label>
                <input
                  type="number"
                  value={formSortOrder}
                  onChange={(e) => setFormSortOrder(parseInt(e.target.value) || 0)}
                  className="w-full bg-[#FFF8F2] dark:bg-[#241E19] text-[#5A3E2B] dark:text-[#F3EDE7] border border-[#EFE5DC] dark:border-slate-700 rounded-xl px-3 py-2 focus:outline-none focus:border-[#C9A27E]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#EFE5DC] dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-full border border-[#EFE5DC] dark:border-slate-700 text-[#786556] dark:text-[#B3A294] font-semibold hover:bg-[#F5EBE1] dark:hover:bg-[#342B23] transition-colors"
                >
                  {String(t("common.cancel", "إلغاء"))}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2 rounded-full bg-gradient-to-r from-[#D9B99A] to-[#C9A27E] text-white font-bold shadow-md hover:brightness-105 transition-all flex items-center gap-2 disabled:opacity-50"
                >
                  {isSubmitting && <LoadingSpinner />}
                  <span>{String(t("common.save", "حفظ"))}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* نافذة تأكيد الحذف النهائي */}
      <ConfirmationModal
        isOpen={Boolean(itemToDelete)}
        onClose={() => setItemToDelete(null)}
        onConfirm={handleDelete}
        title={String(t("systemLists.deleteConfirmTitle", "تأكيد الحذف النهائي"))}
        message={String(
          t("systemLists.deleteConfirmMessage", "هل أنت متأكد من حذف هذا العنصر نهائيًا؟ لا يمكن التراجع عن الحذف."),
        )}
        confirmText={String(t("systemLists.delete", "حذف"))}
        cancelText={String(t("common.cancel", "إلغاء"))}
        isLoading={isDeleting}
      />

      {/* نافذة تأكيد التعطيل */}
      <ConfirmationModal
        isOpen={Boolean(itemToDeactivate)}
        onClose={() => setItemToDeactivate(null)}
        onConfirm={handleDeactivate}
        title={String(t("systemLists.deactivateConfirmTitle", "تأكيد تعطيل العنصر"))}
        message={String(t("systemLists.deactivateConfirmMessage", "هل أنت أصلًا متاكد من تعطيل هذا العنصر؟"))}
        confirmText={String(t("systemLists.deactivate", "تعطيل"))}
        cancelText={String(t("common.cancel", "إلغاء"))}
        isLoading={isDeactivating}
      />
    </div>
  );
};

export default SystemListsPage;
