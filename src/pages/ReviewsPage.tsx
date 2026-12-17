import React, { useState, useEffect, useCallback } from "react";
import {
  MessageSquare,
  Search,
  RefreshCw,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Star,
  User,
  Package,
} from "lucide-react";
import { getAdminReviews, approveReview, deleteReview, type Review } from "../api/reviewsApi";
import ConfirmationModal from "../components/ConfirmationModal";
import { useToast } from "../components/Toast";
import { formatDateDisplay } from "../utils/userUtils";
import { tr } from "../i18n/tr";
import { useRole } from "../context/RoleContext";

type FilterTab = "all" | "approved" | "pending";

export const ReviewsPage: React.FC = () => {
  const { hasPermission } = useRole();
  const { showSuccess, showError } = useToast();

  const [reviews, setReviews] = useState<Review[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [searchTerm, setSearchTerm] = useState<string>("");

  const [approvingId, setApprovingId] = useState<string | null>(null);

  // Delete Confirmation
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
  const [reviewToDelete, setReviewToDelete] = useState<Review | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const loadReviews = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      let isApprovedFilter: boolean | undefined = undefined;
      if (activeTab === "approved") isApprovedFilter = true;
      if (activeTab === "pending") isApprovedFilter = false;

      const res = await getAdminReviews(isApprovedFilter);
      setReviews(res.reviews);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.fad744be");
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const handleApprove = async (review: Review) => {
    setApprovingId(review.id);
    try {
      await approveReview(review.id);
      showSuccess(tr("auto.4c4f70d0"));
      loadReviews();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.cd2e086f");
      showError(msg);
    } finally {
      setApprovingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!reviewToDelete) return;
    setIsDeleting(true);
    try {
      await deleteReview(reviewToDelete.id);
      showSuccess(tr("auto.2f5cf4b8"));
      setIsDeleteModalOpen(false);
      setReviewToDelete(null);
      loadReviews();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.f6e2777e");
      showError(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredReviews = reviews.filter((rev) => {
    const term = searchTerm.toLowerCase();
    const prodName = rev.productName || rev.product?.name || "";
    const custName = rev.customerName || "";
    const comment = rev.comment || rev.content || "";
    return (
      prodName.toLowerCase().includes(term) ||
      custName.toLowerCase().includes(term) ||
      comment.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6 text-[#5A3E2B] dark:text-[#F3EDE7]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold flex items-center gap-2">
            <MessageSquare className="w-7 h-7 text-[#C9A27E]" />
            <span>{tr("auto.1c6cc20e")}</span>
          </h1>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-1">{tr("auto.49f4e98a")}</p>
        </div>

        <button
          onClick={loadReviews}
          className="p-2.5 bg-[#FFFBF7] dark:bg-[#27201B] border border-[#EFE5DC] dark:border-slate-800 hover:bg-[#F5EBE1] text-[#5A3E2B] dark:text-[#F3EDE7] rounded-full transition-all self-start sm:self-auto"
          title={tr("auto.bfa05035")}
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Tabs & Search Bar */}
      <div className="bg-[#FFFBF7] dark:bg-[#27201B] p-4 rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-1 bg-[#F5EBE1] dark:bg-[#342B23] p-1 rounded-full text-xs font-semibold w-full md:w-auto">
          <button
            onClick={() => setActiveTab("all")}
            className={`flex-1 md:flex-none px-4 py-1.5 rounded-full transition-all ${
              activeTab === "all"
                ? "bg-gradient-to-r from-[#D9B99A] to-[#C9A27E] text-white font-bold shadow-xs"
                : "text-[#786556] dark:text-[#B3A294]"
            }`}
          >
            {tr("auto.11fdef2d")}
          </button>
          <button
            onClick={() => setActiveTab("pending")}
            className={`flex-1 md:flex-none px-4 py-1.5 rounded-full transition-all ${
              activeTab === "pending"
                ? "bg-gradient-to-r from-[#D9B99A] to-[#C9A27E] text-white font-bold shadow-xs"
                : "text-[#786556] dark:text-[#B3A294]"
            }`}
          >
            {tr("auto.cd1d5773")}
          </button>
          <button
            onClick={() => setActiveTab("approved")}
            className={`flex-1 md:flex-none px-4 py-1.5 rounded-full transition-all ${
              activeTab === "approved"
                ? "bg-gradient-to-r from-[#D9B99A] to-[#C9A27E] text-white font-bold shadow-xs"
                : "text-[#786556] dark:text-[#B3A294]"
            }`}
          >
            {tr("auto.7252c74e")}
          </button>
        </div>

        <div className="relative flex-1 max-w-md w-full">
          <Search className="w-4 h-4 text-[#786556] absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={tr("auto.41f18654")}
            className="w-full pr-10 pl-4 py-2 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-[#C9A27E]"
          />
        </div>
      </div>

      {/* Content State */}
      {isLoading ? (
        <div className="py-16 text-center text-[#786556] space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#C9A27E]" />
          <p className="text-xs font-semibold">{tr("auto.8db04b10")}</p>
        </div>
      ) : error ? (
        <div className="p-6 bg-[#A94438]/10 border border-[#A94438]/30 rounded-[24px] text-[#A94438] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <span className="text-xs font-semibold">{error}</span>
          </div>
          <button onClick={loadReviews} className="btn-primary text-xs">
            {tr("auto.2e47b5f2")}
          </button>
        </div>
      ) : filteredReviews.length === 0 ? (
        <div className="py-16 bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 text-center space-y-3">
          <MessageSquare className="w-10 h-10 text-[#C9A27E] mx-auto opacity-50" />
          <p className="text-sm font-bold">{tr("auto.873d0f9a")}</p>
          <p className="text-xs text-[#786556]">{tr("auto.68a37d97")}</p>
        </div>
      ) : (
        <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] overflow-hidden">
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="w-full text-right text-xs">
              <thead className="bg-[#F5EBE1] dark:bg-[#342B23] text-[#786556] dark:text-[#B3A294] font-semibold border-b border-[#EFE5DC] dark:border-slate-800">
                <tr>
                  <th className="p-3.5">{tr("auto.e91b56f1")}</th>
                  <th className="p-3.5">{tr("auto.8adba91e")}</th>
                  <th className="p-3.5">{tr("auto.1e5bdf64")}</th>
                  <th className="p-3.5">{tr("auto.e684b15a")}</th>
                  <th className="p-3.5">{tr("auto.d94d702d")}</th>
                  <th className="p-3.5">{tr("auto.d6370401")}</th>
                  <th className="p-3.5 text-center">{tr("auto.8edfb81a")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE5DC]/60 dark:divide-slate-800">
                {filteredReviews.map((rev) => {
                  const isApproved = rev.isApproved ?? rev.status === "APPROVED";
                  const prodName = rev.productName || rev.product?.name || tr("auto.67a95898");
                  const custName = rev.customerName || tr("auto.09a410bc");
                  const commentText = rev.comment || rev.content || tr("auto.36a0a300");
                  const isApproving = approvingId === rev.id;

                  return (
                    <tr key={rev.id} className="hover:bg-[#F5EBE1]/40 dark:hover:bg-[#342B23]/40 transition-colors">
                      <td className="p-3.5 font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">
                        <div className="flex items-center gap-2">
                          <Package className="w-4 h-4 text-[#C9A27E] shrink-0" />
                          <span className="truncate max-w-[160px]">{prodName}</span>
                        </div>
                      </td>
                      <td className="p-3.5 font-semibold">
                        <div className="flex items-center gap-2">
                          <User className="w-3.5 h-3.5 text-[#786556] shrink-0" />
                          <div>
                            <span className="block">{custName}</span>
                            {rev.customerEmail && (
                              <span className="text-[10px] text-[#786556] block">{rev.customerEmail}</span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="p-3.5">
                        <div className="flex items-center gap-1 text-[#C99A2E]">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`w-3.5 h-3.5 ${
                                star <= (rev.rating ?? 0)
                                  ? "fill-[#C99A2E] text-[#C99A2E]"
                                  : "text-slate-300 dark:text-slate-700"
                              }`}
                            />
                          ))}
                          <span className="text-xs font-bold mr-1 text-[#5A3E2B] dark:text-[#F3EDE7]">
                            ({rev.rating ?? "—"})
                          </span>
                        </div>
                      </td>
                      <td className="p-3.5 max-w-xs leading-relaxed text-[#5A3E2B] dark:text-[#F3EDE7]">
                        {commentText}
                      </td>
                      <td className="p-3.5 text-[#786556] font-mono text-[11px]">{formatDateDisplay(rev.createdAt)}</td>
                      <td className="p-3.5">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold inline-block ${
                            isApproved ? "bg-[#5E8C6A]/15 text-[#5E8C6A]" : "bg-[#C99A2E]/15 text-[#C99A2E]"
                          }`}
                        >
                          {isApproved ? tr("auto.b9e290a2") : tr("auto.3c8670fa")}
                        </span>
                      </td>
                      <td className="p-3.5 text-center">
                        <div className="flex items-center justify-center gap-2">
                          {!isApproved && hasPermission("reviews.edit") && (
                            <button
                              onClick={() => handleApprove(rev)}
                              disabled={isApproving}
                              className="px-2.5 py-1 bg-[#5E8C6A] hover:bg-emerald-700 text-white text-[10px] font-bold rounded-lg transition-colors flex items-center gap-1"
                              title={tr("auto.c09fe1c3")}
                            >
                              {isApproving ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3 h-3" />
                              )}
                              <span>{tr("auto.f8ad8d23")}</span>
                            </button>
                          )}

                          {hasPermission("reviews.delete") && (
                            <button
                              onClick={() => {
                                setReviewToDelete(rev);
                                setIsDeleteModalOpen(true);
                              }}
                              className="p-1.5 text-[#A94438] hover:bg-[#A94438]/10 rounded-lg transition-colors"
                              title={tr("auto.916e8814")}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={isDeleteModalOpen}
        title={tr("auto.6b482e51")}
        message={tr("auto.d116ff97")}
        confirmText={tr("auto.0484385d")}
        cancelText={tr("auto.98df46fb")}
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setReviewToDelete(null);
        }}
      />
    </div>
  );
};

export default ReviewsPage;
