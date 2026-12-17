import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  FileText,
  Edit2,
  AlertOctagon,
  RefreshCw,
  X,
  CheckCircle,
  Globe,
  Bold,
  Italic,
  Underline,
  Heading1,
  Heading2,
  List,
  ListOrdered,
  Quote,
  Eye,
  Code,
} from "lucide-react";
import axios from "axios";
import Table, { type Column } from "../components/Table";
import StatusBadge from "../components/StatusBadge";
import { useToast } from "../components/Toast";
import LoadingSpinner from "../components/LoadingSpinner";
import { useRole } from "../context/RoleContext";
import { getStaticPages, updateStaticPage, type StaticPage } from "../api/staticPagesApi";
import { getApiErrorMessage } from "../utils/apiUtils";
import DOMPurify from "dompurify";
import { tr } from "../i18n/tr";

export const StaticPagesPage: React.FC = () => {
  const { showError, showSuccess } = useToast();
  const { currentRole, hasPermission } = useRole();

  const [pages, setPages] = useState<StaticPage[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState<boolean>(false);

  // Modal State
  const [editingPage, setEditingPage] = useState<StaticPage | null>(null);
  const [formData, setFormData] = useState<{
    titleAr: string;
    titleEn: string;
    contentAr: string;
    contentEn: string;
    seoTitle: string;
    seoDescription: string;
    isPublished: boolean;
  }>({
    titleAr: "",
    titleEn: "",
    contentAr: "",
    contentEn: "",
    seoTitle: "",
    seoDescription: "",
    isPublished: true,
  });
  const [editorTab, setEditorTab] = useState<"editor" | "preview">("editor");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const fetchPages = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setAccessDenied(false);

    const isAdmin = currentRole === "full_admin";
    if (!isAdmin && !hasPermission("pages.view")) {
      setAccessDenied(true);
      setIsLoading(false);
      return;
    }

    try {
      const res = await getStaticPages();
      setPages(res.pages);
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 403) {
        setAccessDenied(true);
      } else {
        const msg = getApiErrorMessage(err, tr("auto.431d1bc5"));
        setError(msg);
        showError(msg);
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentRole, hasPermission, showError]);

  useEffect(() => {
    fetchPages();
  }, [fetchPages]);

  const handleOpenEditModal = (pageItem: StaticPage) => {
    setEditingPage(pageItem);
    setFormData({
      titleAr: pageItem.titleAr || pageItem.title || "",
      titleEn: pageItem.titleEn || "",
      contentAr: pageItem.contentAr || pageItem.content || "",
      contentEn: pageItem.contentEn || "",
      seoTitle: pageItem.seoTitle || "",
      seoDescription: pageItem.seoDescription || "",
      isPublished: pageItem.isPublished ?? true,
    });
    setEditorTab("editor");
  };

  const handleCloseModal = () => {
    setEditingPage(null);
  };

  // Rich Text Formatting Helpers
  const insertFormatting = (tagOpen: string, tagClose: string = "") => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = formData.contentAr.substring(start, end);
    const replacement = `${tagOpen}${selectedText || tr("auto.bdf03dd5")}${tagClose}`;

    const newContent = formData.contentAr.substring(0, start) + replacement + formData.contentAr.substring(end);

    setFormData((prev) => ({ ...prev, contentAr: newContent }));

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(
        start + tagOpen.length,
        start + tagOpen.length + (selectedText ? selectedText.length : 6),
      );
    }, 50);
  };

  const handleSavePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPage) return;

    if (!formData.titleAr.trim()) {
      showError(tr("auto.08b046f0"));
      return;
    }

    setIsSubmitting(true);
    try {
      const updated = await updateStaticPage(editingPage.id, {
        titleAr: formData.titleAr.trim(),
        titleEn: formData.titleEn.trim() || undefined,
        contentAr: formData.contentAr.trim(),
        contentEn: formData.contentEn.trim() || undefined,
        seoTitle: formData.seoTitle.trim() || undefined,
        seoDescription: formData.seoDescription.trim() || undefined,
        isPublished: formData.isPublished,
      });

      setPages((prev) => prev.map((item) => (item.id === editingPage.id ? { ...item, ...updated } : item)));
      showSuccess(tr("auto.0b7a354d"));
      handleCloseModal();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, tr("auto.725aadaa"));
      showError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isAdminUser = currentRole === "full_admin";
  if (accessDenied || (!isAdminUser && !hasPermission("pages.view"))) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center text-center p-8 bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 space-y-4">
        <div className="w-16 h-16 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center">
          <AlertOctagon className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-xl font-bold font-heading text-[#5A3E2B] dark:text-[#F3EDE7]">{tr("auto.ec854b2d")}</h2>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-2 max-w-md">
            {tr("auto.09aea0fa")}
            <code className="font-mono bg-[#F5EBE1] dark:bg-slate-800 px-1.5 py-0.5 rounded text-[#5A3E2B] dark:text-slate-200">
              pages.view
            </code>
            ).
          </p>
        </div>
        <button onClick={fetchPages} className="btn-secondary text-xs flex items-center gap-2 mt-4">
          <RefreshCw className="w-4 h-4" />
          <span>{tr("auto.2e47b5f2")}</span>
        </button>
      </div>
    );
  }

  const columns: Column<StaticPage>[] = [
    {
      key: "title",
      header: tr("auto.bf1789ff"),
      render: (p) => (
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#F5EBE1] dark:bg-slate-800 text-[#C9A27E] flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <span className="font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">{p.titleAr || p.title || p.id}</span>
            <p className="text-[11px] text-[#786556] dark:text-[#B3A294]">
              {p.contentAr || p.content
                ? `${(p.contentAr || p.content || "").substring(0, 50).replace(/<[^>]*>?/gm, "")}...`
                : tr("auto.614dbf70")}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "slug",
      header: tr("auto.bf73e986"),
      render: (p) => (
        <span className="font-mono text-xs dir-ltr inline-block text-[#C9A27E] bg-[#F5EBE1]/60 dark:bg-slate-800 px-2.5 py-1 rounded-full border border-[#EFE5DC]">
          /{p.slug || p.id}
        </span>
      ),
    },
    {
      key: "status",
      header: tr("auto.3ead1c96"),
      render: (p) => {
        const isPub = p.isPublished ?? true;
        return (
          <StatusBadge
            status={isPub ? "delivered" : "cancelled"}
            label={isPub ? tr("auto.7cbd3b12") : tr("auto.b41c2947")}
          />
        );
      },
    },
    {
      key: "actions",
      header: tr("auto.732b0b6a"),
      render: (p) =>
        hasPermission("pages.edit") ? (
          <button
            onClick={() => handleOpenEditModal(p)}
            className="btn-secondary text-xs flex items-center gap-1.5 py-1 px-3"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>{tr("auto.b4f76c3a")}</span>
          </button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FFFBF7] dark:bg-[#27201B] p-6 rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)]">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#5A3E2B] dark:text-[#F3EDE7] flex items-center gap-2">
            <FileText className="w-7 h-7 text-[#C9A27E]" />
            {tr("auto.84257b59")}
            {pages.length})
          </h1>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-1">{tr("auto.f99b6025")}</p>
        </div>

        <button onClick={fetchPages} className="btn-secondary text-xs flex items-center gap-2 w-fit">
          <RefreshCw className="w-4 h-4" />
          <span>{tr("auto.4309a75e")}</span>
        </button>
      </div>

      {error && (
        <div className="p-4 bg-red-500/15 border border-red-500/40 rounded-[20px] text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={fetchPages} className="underline font-bold">
            {tr("auto.2e47b5f2")}
          </button>
        </div>
      )}

      {/* Table Container */}
      <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] p-6">
        <Table
          columns={columns}
          data={pages}
          currentPage={1}
          totalPages={1}
          onPageChange={() => {}}
          isLoading={isLoading}
          getItemId={(item) => item.id}
          emptyMessage={tr("auto.4bb26027")}
        />
      </div>

      {/* Modal Edit Static Page */}
      {editingPage && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[28px] border border-[#EFE5DC] dark:border-slate-800 shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-6 pb-4 border-b border-[#EFE5DC] dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#F5EBE1] dark:bg-slate-800 border border-[#EFE5DC] dark:border-slate-700 flex items-center justify-center text-[#C9A27E]">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-heading font-bold text-lg text-[#5A3E2B] dark:text-[#F3EDE7]">
                    {tr("auto.382fa4ce")} {editingPage.titleAr || editingPage.title || editingPage.id}
                  </h3>
                  <p className="text-xs text-[#786556] font-mono dir-ltr text-right">
                    /{editingPage.slug || editingPage.id}
                  </p>
                </div>
              </div>

              <button onClick={handleCloseModal} className="p-1.5 rounded-full hover:bg-[#F5EBE1] text-[#786556]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePage} className="p-6 space-y-4 text-xs overflow-y-auto grow">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                    {tr("auto.e45fb16d")}
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.titleAr}
                    onChange={(e) => setFormData({ ...formData, titleAr: e.target.value })}
                    aria-label={tr("auto.e45fb16d")}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                    {tr("auto.09c6480f")}
                  </label>
                  <input
                    type="text"
                    value={formData.titleEn}
                    onChange={(e) => setFormData({ ...formData, titleEn: e.target.value })}
                    aria-label={tr("auto.09c6480f")}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E] dir-ltr text-left"
                  />
                </div>
              </div>

              {/* Rich Text Editor Toolbar */}
              <div className="border border-[#EFE5DC] dark:border-slate-800 rounded-2xl overflow-hidden bg-[#F5EBE1]/40 dark:bg-slate-800/50">
                <div className="p-2 bg-[#F5EBE1] dark:bg-slate-800 flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE5DC] dark:border-slate-700">
                  <div className="flex items-center gap-1 flex-wrap">
                    <button
                      type="button"
                      onClick={() => insertFormatting("<b>", "</b>")}
                      className="p-1.5 rounded-lg bg-[#FFFBF7] dark:bg-slate-900 text-[#5A3E2B] dark:text-[#F3EDE7] hover:bg-[#C9A27E] hover:text-white transition-colors"
                      title={tr("auto.357b7d89")}
                    >
                      <Bold className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => insertFormatting("<i>", "</i>")}
                      className="p-1.5 rounded-lg bg-[#FFFBF7] dark:bg-slate-900 text-[#5A3E2B] dark:text-[#F3EDE7] hover:bg-[#C9A27E] hover:text-white transition-colors"
                      title={tr("auto.f1909cc3")}
                    >
                      <Italic className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => insertFormatting("<u>", "</u>")}
                      className="p-1.5 rounded-lg bg-[#FFFBF7] dark:bg-slate-900 text-[#5A3E2B] dark:text-[#F3EDE7] hover:bg-[#C9A27E] hover:text-white transition-colors"
                      title={tr("auto.bff189a8")}
                    >
                      <Underline className="w-4 h-4" />
                    </button>
                    <div className="w-px h-5 bg-[#EFE5DC] dark:bg-slate-700 mx-1" />
                    <button
                      type="button"
                      onClick={() => insertFormatting("<h1>", "</h1>")}
                      className="p-1.5 rounded-lg bg-[#FFFBF7] dark:bg-slate-900 text-[#5A3E2B] dark:text-[#F3EDE7] hover:bg-[#C9A27E] hover:text-white transition-colors"
                      title={tr("auto.5bebf189")}
                    >
                      <Heading1 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => insertFormatting("<h2>", "</h2>")}
                      className="p-1.5 rounded-lg bg-[#FFFBF7] dark:bg-slate-900 text-[#5A3E2B] dark:text-[#F3EDE7] hover:bg-[#C9A27E] hover:text-white transition-colors"
                      title={tr("auto.149d49e3")}
                    >
                      <Heading2 className="w-4 h-4" />
                    </button>
                    <div className="w-px h-5 bg-[#EFE5DC] dark:bg-slate-700 mx-1" />
                    <button
                      type="button"
                      onClick={() => insertFormatting("<ul>\n  <li>", "</li>\n</ul>")}
                      className="p-1.5 rounded-lg bg-[#FFFBF7] dark:bg-slate-900 text-[#5A3E2B] dark:text-[#F3EDE7] hover:bg-[#C9A27E] hover:text-white transition-colors"
                      title={tr("auto.7cf27f43")}
                    >
                      <List className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => insertFormatting("<ol>\n  <li>", "</li>\n</ol>")}
                      className="p-1.5 rounded-lg bg-[#FFFBF7] dark:bg-slate-900 text-[#5A3E2B] dark:text-[#F3EDE7] hover:bg-[#C9A27E] hover:text-white transition-colors"
                      title={tr("auto.fbb1f089")}
                    >
                      <ListOrdered className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => insertFormatting("<blockquote>", "</blockquote>")}
                      className="p-1.5 rounded-lg bg-[#FFFBF7] dark:bg-slate-900 text-[#5A3E2B] dark:text-[#F3EDE7] hover:bg-[#C9A27E] hover:text-white transition-colors"
                      title={tr("auto.118af8bc")}
                    >
                      <Quote className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1 bg-[#FFFBF7] dark:bg-slate-900 p-1 rounded-xl border border-[#EFE5DC] dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setEditorTab("editor")}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 ${
                        editorTab === "editor"
                          ? "bg-[#C9A27E] text-white"
                          : "text-[#786556] dark:text-[#B3A294] hover:text-[#5A3E2B]"
                      }`}
                    >
                      <Code className="w-3.5 h-3.5" />
                      <span>{tr("auto.1773cfca")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorTab("preview")}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 ${
                        editorTab === "preview"
                          ? "bg-[#C9A27E] text-white"
                          : "text-[#786556] dark:text-[#B3A294] hover:text-[#5A3E2B]"
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{tr("auto.94b4f709")}</span>
                    </button>
                  </div>
                </div>

                {editorTab === "editor" ? (
                  <textarea
                    ref={textareaRef}
                    rows={8}
                    required
                    value={formData.contentAr}
                    onChange={(e) => setFormData({ ...formData, contentAr: e.target.value })}
                    placeholder={tr("auto.40e90193")}
                    className="w-full p-4 bg-transparent border-none text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none leading-relaxed font-sans"
                  />
                ) : (
                  <div
                    className="p-4 min-h-[220px] bg-[#FFFBF7] dark:bg-[#1F1915] text-[#5A3E2B] dark:text-[#F3EDE7] prose dark:prose-invert max-w-none text-xs leading-relaxed"
                    dangerouslySetInnerHTML={{
                      __html: DOMPurify.sanitize(formData.contentAr || tr("auto.07475f2f")),
                    }}
                  />
                )}
              </div>

              <div>
                <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                  {tr("auto.09b248ec")}
                </label>
                <textarea
                  rows={4}
                  value={formData.contentEn}
                  onChange={(e) => setFormData({ ...formData, contentEn: e.target.value })}
                  placeholder="Enter page content in English..."
                  className="w-full p-3.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none leading-relaxed dir-ltr text-left"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                    {tr("auto.59d6c806")}
                  </label>
                  <input
                    type="text"
                    value={formData.seoTitle}
                    onChange={(e) => setFormData({ ...formData, seoTitle: e.target.value })}
                    placeholder={tr("auto.b0f22abb")}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                    {tr("auto.e242a2ea")}
                  </label>
                  <input
                    type="text"
                    value={formData.seoDescription}
                    onChange={(e) => setFormData({ ...formData, seoDescription: e.target.value })}
                    placeholder={tr("auto.5aacf338")}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="isPublishedToggle"
                  checked={formData.isPublished}
                  onChange={(e) => setFormData({ ...formData, isPublished: e.target.checked })}
                  className="w-4 h-4 text-[#5A3E2B] rounded accent-[#C9A27E]"
                />
                <label
                  htmlFor="isPublishedToggle"
                  className="font-bold text-[#5A3E2B] dark:text-[#F3EDE7] cursor-pointer"
                >
                  {tr("auto.0b0e602a")}
                </label>
              </div>

              <div className="pt-4 border-t border-[#EFE5DC] dark:border-slate-800 flex items-center justify-end gap-3 shrink-0">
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

export default StaticPagesPage;
