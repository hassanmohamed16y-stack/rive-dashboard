import React, { useState, useEffect, useCallback } from "react";
import {
  Image as ImageIcon,
  Plus,
  Edit2,
  Trash2,
  AlertOctagon,
  RefreshCw,
  X,
  CheckCircle,
  Link as LinkIcon,
  Upload,
  Loader2,
  Globe,
  ArrowUpDown,
  Calendar,
} from "lucide-react";
import axios from "axios";
import { useToast } from "../components/Toast";
import LoadingSpinner from "../components/LoadingSpinner";
import StatusBadge from "../components/StatusBadge";
import ConfirmationModal from "../components/ConfirmationModal";
import { useRole } from "../context/RoleContext";
import {
  getAdminBanners,
  createBanner,
  updateBanner,
  deleteBanner,
  type HomepageBanner,
  type BannerInput,
} from "../api/bannersApi";
import { uploadImage, isAllowedImageFile, isGifFile } from "../api/uploadApi";
import MediaUploadField from "../components/MediaUploadField";
import { getApiErrorMessage } from "../utils/apiUtils";
import { isValidImageUrl } from "../utils/urlUtils";
import { tr } from "../i18n/tr";

import DateInput from "../components/DateInput";
const getDefaultDates = () => {
  const now = new Date();
  const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const formatDate = (d: Date) => d.toISOString().split("T")[0];
  return {
    startsAt: formatDate(now),
    endsAt: formatDate(nextMonth),
  };
};

export const BannersPage: React.FC = () => {
  const { showError, showSuccess } = useToast();
  const { currentRole, hasPermission } = useRole();

  const [banners, setBanners] = useState<HomepageBanner[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState<boolean>(false);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingBanner, setEditingBanner] = useState<HomepageBanner | null>(null);

  // Form State
  const defaults = getDefaultDates();
  const [formData, setFormData] = useState({
    titleAr: "",
    subtitleAr: "",
    imageUrl: "",
    videoUrl: "",
    mobileVideoUrl: "",
    linkUrl: "",
    startsAt: defaults.startsAt,
    endsAt: defaults.endsAt,
    sortOrder: 0,
    isActive: true,
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isUploadingImage, setIsUploadingImage] = useState<boolean>(false);

  // Delete Confirmation Modal State
  const [deletingBanner, setDeletingBanner] = useState<HomepageBanner | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const fetchBanners = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setAccessDenied(false);

    const isAdmin = currentRole === "full_admin";
    if (!isAdmin && !hasPermission("banners.view")) {
      setAccessDenied(true);
      setIsLoading(false);
      return;
    }

    try {
      const res = await getAdminBanners();
      setBanners(res.banners);
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 403) {
        setAccessDenied(true);
      } else {
        const msg = getApiErrorMessage(err, tr("auto.ae0205a1"));
        setError(msg);
        showError(msg);
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentRole, hasPermission, showError]);

  useEffect(() => {
    fetchBanners();
  }, [fetchBanners]);

  const calculateBannerStatus = (banner: HomepageBanner) => {
    const isActive = banner.isActive ?? true;
    return isActive
      ? { key: "active" as const, label: tr("auto.41b05461") }
      : { key: "inactive" as const, label: tr("auto.cbc18737") };
  };

  const handleOpenAddModal = () => {
    const d = getDefaultDates();
    setEditingBanner(null);
    setFormData({
      titleAr: "",
      subtitleAr: "",
      imageUrl: "",
      videoUrl: "",
      mobileVideoUrl: "",
      linkUrl: "",
      startsAt: d.startsAt,
      endsAt: d.endsAt,
      sortOrder: 0,
      isActive: true,
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (b: HomepageBanner) => {
    const d = getDefaultDates();
    const formatInputDate = (isoStr?: string) => {
      if (!isoStr) return "";
      try {
        return new Date(isoStr).toISOString().split("T")[0];
      } catch {
        return isoStr;
      }
    };

    setEditingBanner(b);
    setFormData({
      titleAr: b.titleAr || b.title || "",
      subtitleAr: b.subtitleAr || "",
      imageUrl: b.imageUrl || "",
      videoUrl: b.videoUrl || "",
      mobileVideoUrl: b.mobileVideoUrl || "",
      linkUrl: b.linkUrl || "",
      startsAt: formatInputDate(b.startsAt) || d.startsAt,
      endsAt: formatInputDate(b.endsAt) || d.endsAt,
      sortOrder: b.sortOrder ?? 0,
      isActive: b.isActive ?? true,
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];

    if (file) {
      if (isGifFile(file)) {
        setFormErrors((prev) => ({
          ...prev,
          image: tr("auto.907bc333"),
        }));
        return;
      }

      if (!isAllowedImageFile(file)) {
        setFormErrors((prev) => ({
          ...prev,
          image: tr("auto.ca0800cc"),
        }));
        return;
      }

      setFormErrors((prev) => {
        const { image: _img, ...rest } = prev;
        return rest;
      });

      setIsUploadingImage(true);
      try {
        const url = await uploadImage(file);
        if (url) {
          setFormData((prev) => ({ ...prev, imageUrl: url }));
          showSuccess(tr("auto.3e570ddc"));
        } else {
          showError(tr("auto.038213c7"));
        }
      } catch (err: unknown) {
        const msg = getApiErrorMessage(err, tr("auto.f9eb8c47"));
        showError(msg);
      } finally {
        setIsUploadingImage(false);
      }
    }
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();

    const errors: Record<string, string> = {};
    if (!formData.titleAr.trim()) {
      errors.titleAr = tr("auto.ab2f385e");
    }
    if (!formData.imageUrl.trim()) {
      errors.image = tr("auto.a62d7c37");
    }
    if (!formData.startsAt) {
      errors.startsAt = tr("auto.5ca37bbc");
    }
    if (!formData.endsAt) {
      errors.endsAt = tr("auto.cf813f80");
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: BannerInput = {
        titleAr: formData.titleAr.trim(),
        subtitleAr: formData.subtitleAr.trim() || undefined,
        startsAt: new Date(formData.startsAt).toISOString(),
        endsAt: new Date(formData.endsAt).toISOString(),
        imageUrl: formData.imageUrl.trim(),
        videoUrl: formData.videoUrl.trim(),
        mobileVideoUrl: formData.mobileVideoUrl.trim(),
        linkUrl: formData.linkUrl.trim() || undefined,
        sortOrder: Number(formData.sortOrder || 0),
        isActive: formData.isActive,
      };

      if (editingBanner) {
        const updated = await updateBanner(editingBanner.id, payload);
        setBanners((prev) => prev.map((item) => (item.id === editingBanner.id ? { ...item, ...updated } : item)));
        showSuccess(tr("auto.272d6186"));
      } else {
        const created = await createBanner(payload);
        setBanners((prev) => [created, ...prev]);
        showSuccess(tr("auto.23307f2c"));
      }

      setIsModalOpen(false);
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, tr("auto.9fb812c8"));
      showError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingBanner) return;
    setIsDeleting(true);

    try {
      await deleteBanner(deletingBanner.id);
      setBanners((prev) => prev.filter((b) => b.id !== deletingBanner.id));
      showSuccess(tr("auto.08533116"));
      setDeletingBanner(null);
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, tr("auto.55f98645"));
      showError(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const isAdminUser = currentRole === "full_admin";
  if (accessDenied || (!isAdminUser && !hasPermission("banners.view"))) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center text-center p-8 bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 space-y-4">
        <div className="w-16 h-16 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center">
          <AlertOctagon className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-xl font-bold font-heading text-[#5A3E2B] dark:text-[#F3EDE7]">{tr("auto.ec854b2d")}</h2>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-2 max-w-md">
            {tr("auto.6a4703bc")}
            <code className="font-mono bg-[#F5EBE1] dark:bg-slate-800 px-1.5 py-0.5 rounded text-[#5A3E2B] dark:text-slate-200">
              banners.view
            </code>
            ).
          </p>
        </div>
        <button onClick={fetchBanners} className="btn-secondary text-xs flex items-center gap-2 mt-4">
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
            <ImageIcon className="w-7 h-7 text-[#C9A27E]" />
            {tr("auto.a4a2f04e")}
            {banners.length})
          </h1>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-1">{tr("auto.cc0af9a9")}</p>
        </div>

        {hasPermission("banners.create") && (
          <button
            onClick={handleOpenAddModal}
            className="btn-primary text-xs flex items-center justify-center gap-2 w-fit"
          >
            <Plus className="w-4 h-4" />
            <span>{tr("auto.2557d699")}</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-4 bg-red-500/15 border border-red-500/40 rounded-[20px] text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={fetchBanners} className="underline font-bold">
            {tr("auto.2e47b5f2")}
          </button>
        </div>
      )}

      {/* Banners Cards List */}
      {isLoading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3 bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]">
          <LoadingSpinner />
          <p className="text-xs text-[#786556]">{tr("auto.1724cb61")}</p>
        </div>
      ) : banners.length === 0 ? (
        <div className="bg-[#FFFBF7] dark:bg-[#27201B] p-12 rounded-[24px] border border-[#EFE5DC] text-center space-y-3">
          <ImageIcon className="w-12 h-12 text-[#C9A27E] mx-auto opacity-60" />
          <p className="text-sm font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">{tr("auto.75a538cf")}</p>
          <p className="text-xs text-[#786556]">{tr("auto.7fb347fd")}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {banners.map((b) => {
            const statusInfo = calculateBannerStatus(b);
            const img = b.imageUrl || "";
            const bannerTitle = b.titleAr || b.title || "";

            return (
              <div
                key={b.id}
                className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] overflow-hidden flex flex-col justify-between hover:border-[#C9A27E]/60 transition-all duration-200"
              >
                <div>
                  {/* Banner Image Preview */}
                  <div className="relative h-44 bg-[#F5EBE1] dark:bg-slate-800 overflow-hidden">
                    {img && isValidImageUrl(img) ? (
                      /* snyk:ignore DOM-based Cross-site Scripting (XSS) - sanitized via isValidImageUrl */
                      <img
                        src={img}
                        alt={bannerTitle}
                        className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-[#786556]">
                        <ImageIcon className="w-8 h-8 opacity-40" />
                        <span className="text-[11px] mt-1">{tr("auto.127bde5a")}</span>
                      </div>
                    )}

                    <div className="absolute top-3 right-3">
                      <StatusBadge
                        status={statusInfo.key === "active" ? "delivered" : "cancelled"}
                        label={statusInfo.label}
                      />
                    </div>

                    {b.sortOrder !== undefined && (
                      <div className="absolute bottom-3 left-3 px-2 py-0.5 rounded-lg bg-black/60 text-white text-[10px] font-bold">
                        {tr("auto.7977cb17")} {b.sortOrder}
                      </div>
                    )}
                  </div>

                  <div className="p-5 space-y-2.5">
                    <h3 className="font-heading font-bold text-base text-[#5A3E2B] dark:text-[#F3EDE7]">
                      {bannerTitle}
                    </h3>

                    {b.subtitleAr && <p className="text-xs text-[#786556] truncate">{b.subtitleAr}</p>}

                    {b.linkUrl && (
                      <div className="flex items-center gap-1.5 text-[11px] text-[#C9A27E] font-medium truncate dir-ltr text-right">
                        <LinkIcon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{b.linkUrl}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-4 bg-[#F5EBE1]/40 dark:bg-slate-800/40 border-t border-[#EFE5DC]/60 flex items-center justify-between gap-2">
                  {hasPermission("banners.edit") && (
                    <button
                      onClick={() => handleOpenEditModal(b)}
                      className="btn-secondary text-xs flex items-center gap-1.5 py-1.5 px-3"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>{tr("auto.b4f76c3a")}</span>
                    </button>
                  )}

                  {hasPermission("banners.delete") && (
                    <button
                      onClick={() => setDeletingBanner(b)}
                      className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl transition-colors"
                      title={tr("auto.b40b1917")}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Banner Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[28px] border border-[#EFE5DC] dark:border-slate-800 shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 pb-4 border-b border-[#EFE5DC] dark:border-slate-800 flex items-center justify-between sticky top-0 bg-[#FFFBF7] dark:bg-[#27201B] z-10">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#F5EBE1] dark:bg-slate-800 border border-[#EFE5DC] dark:border-slate-700 flex items-center justify-center text-[#C9A27E]">
                  <ImageIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-heading font-bold text-lg text-[#5A3E2B] dark:text-[#F3EDE7]">
                    {editingBanner ? tr("auto.d1a0460d") : tr("auto.2557d699")}
                  </h3>
                  <p className="text-xs text-[#786556]">{editingBanner ? tr("auto.eb0c6826") : tr("auto.9010c22c")}</p>
                </div>
              </div>

              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-[#F5EBE1] text-[#786556]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBanner} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                  {tr("auto.9ad074f9")}
                </label>
                <input
                  type="text"
                  required
                  value={formData.titleAr}
                  onChange={(e) => setFormData({ ...formData, titleAr: e.target.value })}
                  aria-label={tr("auto.9ad074f9")}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                />
                {formErrors.titleAr && <p className="text-[11px] font-bold text-red-600 mt-1">{formErrors.titleAr}</p>}
              </div>

              <div>
                <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                  {tr("auto.631c0fc3")}
                </label>
                <input
                  type="text"
                  value={formData.subtitleAr}
                  onChange={(e) => setFormData({ ...formData, subtitleAr: e.target.value })}
                  aria-label={tr("auto.631c0fc3")}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                />
              </div>

              {/* Image Upload Input */}
              <div>
                <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                  {tr("auto.2c7bb6ed")}
                </label>
                <div className="space-y-2">
                  <div className="relative">
                    <Globe className="w-4 h-4 text-[#786556] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="url"
                      value={formData.imageUrl}
                      onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                      placeholder={tr("auto.a3e9a86d")}
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E] dir-ltr text-left"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="cursor-pointer btn-secondary text-xs flex items-center gap-2 py-2 px-3 w-fit">
                      {isUploadingImage ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#C9A27E]" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      <span>{isUploadingImage ? tr("auto.688b110b") : tr("auto.6dc279af")}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleImageFileChange}
                        disabled={isUploadingImage}
                        className="hidden"
                      />
                    </label>
                    {formErrors.image && <p className="text-[11px] font-bold text-red-600">{formErrors.image}</p>}
                  </div>
                </div>
              </div>

              {/* Hero videos (optional): the image above stays the poster/fallback */}
              <div className="space-y-3 rounded-xl border border-[#EFE5DC] dark:border-slate-700 p-3">
                <p className="text-[11px] text-[#786556] leading-relaxed">{tr("media.videoHint")}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <MediaUploadField
                    kind="video"
                    label={tr("media.mobileVideo")}
                    previewShape="portrait"
                    value={formData.mobileVideoUrl}
                    onChange={(url) => setFormData((prev) => ({ ...prev, mobileVideoUrl: url }))}
                    onUploaded={showSuccess}
                    onError={showError}
                    disabled={isSubmitting}
                  />
                  <MediaUploadField
                    kind="video"
                    label={tr("media.desktopVideo")}
                    previewShape="landscape"
                    value={formData.videoUrl}
                    onChange={(url) => setFormData((prev) => ({ ...prev, videoUrl: url }))}
                    onUploaded={showSuccess}
                    onError={showError}
                    disabled={isSubmitting}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                    {tr("auto.ab4a02a9")}
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-[#786556] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <DateInput
                      type="date"
                      required
                      value={formData.startsAt}
                      onChange={(e) => setFormData({ ...formData, startsAt: e.target.value })}
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                    />
                  </div>
                  {formErrors.startsAt && (
                    <p className="text-[11px] font-bold text-red-600 mt-1">{formErrors.startsAt}</p>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                    {tr("auto.6f846f6c")}
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-[#786556] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <DateInput
                      type="date"
                      required
                      value={formData.endsAt}
                      onChange={(e) => setFormData({ ...formData, endsAt: e.target.value })}
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                    />
                  </div>
                  {formErrors.endsAt && <p className="text-[11px] font-bold text-red-600 mt-1">{formErrors.endsAt}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                    {tr("auto.f9897ea9")}
                  </label>
                  <div className="relative">
                    <LinkIcon className="w-4 h-4 text-[#786556] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={formData.linkUrl}
                      onChange={(e) => setFormData({ ...formData, linkUrl: e.target.value })}
                      placeholder="/collections/summer"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E] dir-ltr text-left"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] mb-1.5">
                    {tr("auto.cde6282c")}
                  </label>
                  <div className="relative">
                    <ArrowUpDown className="w-4 h-4 text-[#786556] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="number"
                      min="0"
                      value={formData.sortOrder}
                      onChange={(e) => setFormData({ ...formData, sortOrder: parseInt(e.target.value, 10) || 0 })}
                      placeholder="0"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#F5EBE1]/60 dark:bg-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="bannerIsActive"
                  checked={formData.isActive}
                  onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                  className="w-4 h-4 text-[#5A3E2B] rounded accent-[#C9A27E]"
                />
                <label htmlFor="bannerIsActive" className="font-bold text-[#5A3E2B] dark:text-[#F3EDE7] cursor-pointer">
                  {tr("auto.a6083cad")}
                </label>
              </div>

              <div className="pt-4 border-t border-[#EFE5DC] dark:border-slate-800 flex items-center justify-end gap-3">
                <button type="button" onClick={() => setIsModalOpen(false)} className="btn-secondary text-xs">
                  {tr("auto.e776b020")}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || isUploadingImage}
                  className="btn-primary text-xs flex items-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{tr("auto.898769fc")}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      <span>{editingBanner ? tr("auto.41097c7f") : tr("auto.d3bff3a2")}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Delete */}
      <ConfirmationModal
        isOpen={!!deletingBanner}
        title={tr("auto.caa7bba1")}
        message={tr("auto.34d9c3c8", { v0: deletingBanner?.titleAr || deletingBanner?.title })}
        confirmText={tr("auto.107bd070")}
        cancelText={tr("auto.e776b020")}
        isLoading={isDeleting}
        onConfirm={handleDeleteConfirm}
        onClose={() => setDeletingBanner(null)}
      />
    </div>
  );
};

export default BannersPage;
