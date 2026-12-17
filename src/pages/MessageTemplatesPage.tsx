import React, { useState, useEffect, useCallback } from "react";
import {
  Mail,
  MessageSquare,
  Edit2,
  AlertOctagon,
  RefreshCw,
  X,
  CheckCircle,
  ToggleLeft,
  ToggleRight,
  Braces,
} from "lucide-react";
import axios from "axios";
import { useToast } from "../components/Toast";
import LoadingSpinner from "../components/LoadingSpinner";
import StatusBadge from "../components/StatusBadge";
import { useRole } from "../context/RoleContext";
import { getMessageTemplates, updateMessageTemplate, type MessageTemplate } from "../api/messageTemplatesApi";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr } from "../i18n/tr";

const DEFAULT_PLACEHOLDERS = [
  "{{customerName}}",
  "{{orderNumber}}",
  "{{totalAmount}}",
  "{{trackingUrl}}",
  "{{storeName}}",
];

export const MessageTemplatesPage: React.FC = () => {
  const { showError, showSuccess } = useToast();
  const { currentRole, hasPermission } = useRole();

  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState<boolean>(false);

  // Edit Modal State
  const [editingTemplate, setEditingTemplate] = useState<MessageTemplate | null>(null);
  const [formData, setFormData] = useState({
    subject: "",
    body: "",
    isActive: true,
  });
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const fetchTemplates = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setAccessDenied(false);

    const isAdmin = currentRole === "full_admin";
    if (!isAdmin && !hasPermission("templates.view")) {
      setAccessDenied(true);
      setIsLoading(false);
      return;
    }

    try {
      const res = await getMessageTemplates();
      setTemplates(res.templates);
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 403) {
        setAccessDenied(true);
      } else {
        const msg = getApiErrorMessage(err, tr("auto.567c298c"));
        setError(msg);
        showError(msg);
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentRole, hasPermission, showError]);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  const handleOpenEditModal = (tpl: MessageTemplate) => {
    setEditingTemplate(tpl);
    setFormData({
      subject: tpl.subject ?? tpl.emailSubject ?? "",
      body: tpl.bodyAr ?? tpl.body ?? tpl.emailBody ?? tpl.whatsappTemplate ?? "",
      isActive: tpl.isActive ?? tpl.isEmailEnabled ?? tpl.isWhatsappEnabled ?? tpl.active ?? true,
    });
  };

  const handleCloseModal = () => {
    setEditingTemplate(null);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTemplate) return;

    if (!formData.body.trim()) {
      showError(tr("auto.d985faf7"));
      return;
    }

    setIsSubmitting(true);
    try {
      const updated = await updateMessageTemplate(editingTemplate.id, {
        subject: editingTemplate.channel === "email" ? formData.subject.trim() : undefined,
        bodyAr: formData.body.trim(),
        isActive: formData.isActive,
      });

      setTemplates((prev) => prev.map((item) => (item.id === editingTemplate.id ? { ...item, ...updated } : item)));
      showSuccess(tr("auto.1e967b99"));
      handleCloseModal();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, tr("auto.2cbb7328"));
      showError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (tpl: MessageTemplate) => {
    const currentActive = tpl.isActive ?? tpl.isEmailEnabled ?? tpl.isWhatsappEnabled ?? tpl.active ?? true;
    const nextActive = !currentActive;

    try {
      await updateMessageTemplate(tpl.id, {
        isActive: nextActive,
      });

      setTemplates((prev) =>
        prev.map((item) => (item.id === tpl.id ? { ...item, isActive: nextActive, active: nextActive } : item)),
      );
      showSuccess(nextActive ? tr("auto.4b07aca7") : tr("auto.1cd59028"));
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, tr("auto.58baae47"));
      showError(msg);
    }
  };

  const handleInsertPlaceholder = (placeholder: string) => {
    setFormData((prev) => ({
      ...prev,
      body: prev.body + (prev.body.endsWith(" ") || !prev.body ? "" : " ") + placeholder,
    }));
  };

  const isAdminUser = currentRole === "full_admin";
  if (accessDenied || (!isAdminUser && !hasPermission("templates.view"))) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center text-center p-8 bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 space-y-4">
        <div className="w-16 h-16 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center">
          <AlertOctagon className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-xl font-bold font-heading text-[#5A3E2B] dark:text-[#F3EDE7]">{tr("auto.ec854b2d")}</h2>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-2 max-w-md">
            {tr("auto.753ba40c")}
            <code className="font-mono bg-[#F5EBE1] dark:bg-slate-800 px-1.5 py-0.5 rounded text-[#5A3E2B] dark:text-slate-200">
              templates.view
            </code>
            ).
          </p>
        </div>
        <button onClick={fetchTemplates} className="btn-secondary text-xs flex items-center gap-2 mt-4">
          <RefreshCw className="w-4 h-4" />
          <span>{tr("auto.2e47b5f2")}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FFFBF7] dark:bg-[#27201B] p-6 rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)]">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#5A3E2B] dark:text-[#F3EDE7] flex items-center gap-2">
            <Mail className="w-7 h-7 text-[#C9A27E]" />
            {tr("auto.8842b756")}
          </h1>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-1">{tr("auto.d013e761")}</p>
        </div>

        <button onClick={fetchTemplates} className="btn-secondary text-xs flex items-center gap-2 w-fit">
          <RefreshCw className="w-4 h-4" />
          <span>{tr("auto.4309a75e")}</span>
        </button>
      </div>

      {error && (
        <div className="p-4 bg-red-500/15 border border-red-500/40 rounded-[20px] text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={fetchTemplates} className="underline font-bold">
            {tr("auto.2e47b5f2")}
          </button>
        </div>
      )}

      {/* Templates List */}
      {isLoading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3 bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]">
          <LoadingSpinner />
          <p className="text-xs text-[#786556]">{tr("auto.4cff541d")}</p>
        </div>
      ) : templates.length === 0 ? (
        <div className="bg-[#FFFBF7] dark:bg-[#27201B] p-12 rounded-[24px] border border-[#EFE5DC] text-center space-y-3">
          <Mail className="w-12 h-12 text-[#C9A27E] mx-auto opacity-60" />
          <p className="text-sm font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">{tr("auto.34437f1b")}</p>
          <p className="text-xs text-[#786556]">{tr("auto.5ef7cb95")}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {templates.map((tpl) => {
            const isEmail = tpl.channel === "email";
            const isActive = tpl.isActive ?? tpl.isEmailEnabled ?? tpl.isWhatsappEnabled ?? tpl.active ?? true;
            const displayName = tr(`templates.names.${tpl.key}`, {
              defaultValue: tpl.label || tpl.name || tpl.key,
            });
            const subjectText = tpl.subject ?? tpl.emailSubject;
            const bodyText = tpl.bodyAr ?? tpl.body ?? tpl.emailBody ?? tpl.whatsappTemplate;

            return (
              <div
                key={tpl.id}
                className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] p-6 flex flex-col justify-between space-y-4 hover:border-[#C9A27E]/60 transition-all duration-200"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                          isEmail
                            ? "bg-[#C9A27E]/15 text-[#C9A27E]"
                            : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {isEmail ? <Mail className="w-5 h-5" /> : <MessageSquare className="w-5 h-5" />}
                      </div>
                      <div>
                        <h3 className="font-heading font-bold text-base text-[#5A3E2B] dark:text-[#F3EDE7]">
                          {displayName}
                        </h3>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                          isEmail
                            ? "bg-[#F5EBE1] text-[#5A3E2B] border-[#EFE5DC]"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        }`}
                      >
                        {isEmail ? tr("auto.3edea93e") : tr("auto.7b5629bc")}
                      </span>
                      <StatusBadge
                        status={isActive ? "delivered" : "cancelled"}
                        label={isActive ? tr("auto.a41566d2") : tr("auto.a0b026ca")}
                      />
                    </div>
                  </div>

                  {isEmail && subjectText && (
                    <div className="p-3 bg-[#F5EBE1]/60 dark:bg-[#342B23] rounded-2xl text-xs space-y-1 border border-[#EFE5DC]/60">
                      <span className="font-bold text-[#786556] text-[10px]">{tr("auto.3dbfa7f7")}</span>
                      <p className="font-medium text-[#5A3E2B] dark:text-[#F3EDE7]">{subjectText}</p>
                    </div>
                  )}

                  <div className="p-3.5 bg-[#F5EBE1]/40 dark:bg-[#342B23]/50 rounded-2xl text-xs border border-[#EFE5DC]/40 text-[#5A3E2B] dark:text-[#F3EDE7] line-clamp-3 leading-relaxed whitespace-pre-wrap">
                    {bodyText}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[#EFE5DC]/60 dark:border-slate-800">
                  <button
                    onClick={() => handleToggleActive(tpl)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-[#786556] hover:text-[#5A3E2B] transition-colors"
                  >
                    {isActive ? (
                      <ToggleRight className="w-5 h-5 text-[#C9A27E]" />
                    ) : (
                      <ToggleLeft className="w-5 h-5 text-[#786556]" />
                    )}
                    <span>{isActive ? tr("auto.d0174edc") : tr("auto.ebfdd844")}</span>
                  </button>

                  {hasPermission("templates.edit") && (
                    <button
                      onClick={() => handleOpenEditModal(tpl)}
                      className="btn-secondary text-xs flex items-center gap-1.5 py-1.5 px-3"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>{tr("auto.d175d9e8")}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Modal */}
      {editingTemplate && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[28px] border border-[#EFE5DC] dark:border-slate-800 shadow-2xl max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 pb-4 border-b border-[#EFE5DC] dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#F5EBE1] dark:bg-slate-800 border border-[#EFE5DC] dark:border-slate-700 flex items-center justify-center text-[#C9A27E]">
                  {editingTemplate.channel === "email" ? (
                    <Mail className="w-5 h-5" />
                  ) : (
                    <MessageSquare className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className="font-heading font-bold text-lg text-[#5A3E2B] dark:text-[#F3EDE7]">
                    {tr("auto.68e1dd50")} {editingTemplate.label || editingTemplate.name || editingTemplate.key}
                  </h3>
                  <p className="text-xs text-[#786556]">
                    {tr("auto.0c2da89f")}{" "}
                    {editingTemplate.channel === "email" ? tr("auto.3edea93e") : tr("auto.7b5629bc")}
                  </p>
                </div>
              </div>

              <button onClick={handleCloseModal} className="p-1.5 rounded-full hover:bg-[#F5EBE1] text-[#786556]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTemplate} className="p-6 space-y-4 text-xs">
              {editingTemplate.channel === "email" && (
                <div>
                  <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                    {tr("auto.1cea1227")}
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                    aria-label={tr("auto.1cea1227")}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                  />
                </div>
              )}

              {/* Variable Placeholders Helper Note */}
              <div className="p-3 bg-[#F5EBE1] dark:bg-[#342B23] rounded-2xl border border-[#EFE5DC] space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">
                  <Braces className="w-4 h-4 text-[#C9A27E]" />
                  <span>{tr("auto.6e7563ba")}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(editingTemplate.placeholders && editingTemplate.placeholders.length > 0
                    ? editingTemplate.placeholders
                    : DEFAULT_PLACEHOLDERS
                  ).map((ph) => (
                    <button
                      key={ph}
                      type="button"
                      onClick={() => handleInsertPlaceholder(ph)}
                      className="px-2.5 py-1 bg-[#FFFBF7] dark:bg-[#27201B] border border-[#C9A27E]/40 rounded-full text-[11px] font-mono text-[#5A3E2B] dark:text-[#F3EDE7] hover:bg-[#C9A27E] hover:text-white transition-colors"
                    >
                      {ph}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                  {tr("auto.4b2f748f")}
                </label>
                <textarea
                  rows={6}
                  required
                  value={formData.body}
                  onChange={(e) => setFormData({ ...formData, body: e.target.value })}
                  placeholder={tr("auto.c63c702f")}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E] leading-relaxed"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="isActiveToggle"
                  checked={formData.isActive}
                  onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                  className="w-4 h-4 text-[#5A3E2B] rounded accent-[#C9A27E]"
                />
                <label htmlFor="isActiveToggle" className="font-bold text-[#5A3E2B] dark:text-[#F3EDE7] cursor-pointer">
                  {tr("auto.c6875753")}
                </label>
              </div>

              <div className="pt-4 border-t border-[#EFE5DC] dark:border-slate-800 flex items-center justify-end gap-3">
                <button type="button" onClick={handleCloseModal} className="btn-secondary text-xs">
                  {tr("auto.e776b020")}
                </button>
                <button type="submit" disabled={isSubmitting} className="btn-primary text-xs flex items-center gap-2">
                  {isSubmitting ? <LoadingSpinner /> : <CheckCircle className="w-4 h-4" />}
                  <span>{tr("auto.41097c7f")}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default MessageTemplatesPage;
