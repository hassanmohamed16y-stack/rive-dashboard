import React, { useEffect, useState } from "react";
import { Tag, Plus, Search, Percent, Calendar, Hash, Power, Trash2, Gift } from "lucide-react";
import {
  getCoupons,
  createCoupon,
  toggleCouponStatus,
  deleteCoupon,
  type Coupon,
  type CouponInput,
} from "../api/couponsApi";
import CouponFormModal from "../components/CouponFormModal";
import ConfirmationModal from "../components/ConfirmationModal";
import LoadingSpinner from "../components/LoadingSpinner";
import StatusBadge from "../components/StatusBadge";
import { useToast } from "../components/Toast";
import { tr, locale } from "../i18n/tr";
import { useRole } from "../context/RoleContext";
import { logSafe } from "../utils/logSafe";

export const CouponsPage: React.FC = () => {
  const { hasPermission } = useRole();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"all" | "PERCENTAGE" | "FIXED_AMOUNT">("all");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [couponToDelete, setCouponToDelete] = useState<Coupon | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const { showSuccess, showError } = useToast();

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getCoupons();
      setCoupons(res.coupons);
    } catch (err: unknown) {
      console.error(logSafe(err));
      const msg = err instanceof Error ? err.message : tr("auto.6f966b35");
      setError(msg);
      showError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [showError]);

  const handleCreateCoupon = async (input: CouponInput) => {
    try {
      setIsSubmitting(true);
      const created = await createCoupon(input);
      setCoupons((prev) => [created, ...prev]);
      showSuccess(tr("auto.803c32d8", { v0: created.code }));
      setIsModalOpen(false);
    } catch (err: unknown) {
      console.error(logSafe(err));
      const msg = err instanceof Error ? err.message : tr("auto.2325e25b");
      showError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (coupon: Coupon) => {
    try {
      setTogglingId(coupon.id);
      const newActiveState = !coupon.isActive;
      const updated = await toggleCouponStatus(coupon.id, newActiveState);
      setCoupons((prev) => prev.map((c) => (c.id === coupon.id ? updated : c)));
      showSuccess(newActiveState ? tr("auto.103a6a0a", { v0: coupon.code }) : tr("auto.06844547", { v0: coupon.code }));
    } catch (err: unknown) {
      console.error(logSafe(err));
      const msg = err instanceof Error ? err.message : tr("auto.76ab3097");
      showError(msg);
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteCoupon = async () => {
    if (!couponToDelete) return;
    try {
      setIsDeleting(true);
      await deleteCoupon(couponToDelete.id);
      setCoupons((prev) => prev.filter((c) => c.id !== couponToDelete.id));
      showSuccess(tr("auto.1dac45e3", { v0: couponToDelete.code }));
      setCouponToDelete(null);
    } catch (err: unknown) {
      console.error(logSafe(err));
      const msg = err instanceof Error ? err.message : tr("auto.62f858da");
      showError(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredCoupons = coupons.filter((c) => {
    const matchesSearch = c.code.toLowerCase().includes(searchQuery.trim().toLowerCase());
    if (!matchesSearch) return false;
    if (activeTab === "PERCENTAGE") return c.type === "PERCENTAGE";
    if (activeTab === "FIXED_AMOUNT") return c.type === "FIXED_AMOUNT";
    return true;
  });

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-4 bg-red-500/15 border border-red-500/40 rounded-2xl text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={loadData} className="underline font-bold">
            {tr("auto.2e47b5f2")}
          </button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-charcoal dark:text-white flex items-center gap-2">
            <Tag className="w-7 h-7 text-charcoal dark:text-gold" />
            {tr("auto.17acff0d")}
          </h1>
          <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">{tr("auto.81c7997c")}</p>
        </div>

        {hasPermission("coupons.create") && (
          <button
            onClick={() => setIsModalOpen(true)}
            className="btn-primary text-xs flex items-center justify-center gap-2 py-2.5 px-4"
          >
            <Plus className="w-4 h-4" />
            <span>{tr("auto.e656202b")}</span>
          </button>
        )}
      </div>

      <div className="bg-surface dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="relative max-w-md flex-1">
          <Search className="w-4 h-4 text-warm-gray absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr("auto.2d0d2eb5")}
            className="w-full pr-10 pl-4 py-2 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-charcoal focus:outline-none focus:border-gold"
          />
        </div>

        <div className="flex items-center gap-1.5 bg-ivory dark:bg-slate-800 p-1 rounded-xl text-xs font-medium border border-slate-200">
          <button
            onClick={() => setActiveTab("all")}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              activeTab === "all"
                ? "bg-surface dark:bg-slate-700 text-charcoal dark:text-gold font-bold shadow-xs"
                : "text-warm-gray"
            }`}
          >
            {tr("auto.11fdef2d")}
          </button>
          <button
            onClick={() => setActiveTab("PERCENTAGE")}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg transition-all ${
              activeTab === "PERCENTAGE"
                ? "bg-surface dark:bg-slate-700 text-charcoal dark:text-gold font-bold shadow-xs"
                : "text-warm-gray"
            }`}
          >
            <Percent className="w-3.5 h-3.5" />
            <span>{tr("auto.68070543")}</span>
          </button>
          <button
            onClick={() => setActiveTab("FIXED_AMOUNT")}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg transition-all ${
              activeTab === "FIXED_AMOUNT"
                ? "bg-surface dark:bg-slate-700 text-charcoal dark:text-gold font-bold shadow-xs"
                : "text-warm-gray"
            }`}
          >
            <Gift className="w-3.5 h-3.5" />
            <span>{tr("auto.98046ae9")}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-surface p-12 rounded-2xl border border-slate-200 flex justify-center items-center">
          <LoadingSpinner message={tr("auto.12ff7bca")} />
        </div>
      ) : filteredCoupons.length === 0 ? (
        <div className="bg-surface p-12 rounded-2xl border border-slate-200 text-center space-y-3">
          <Tag className="w-12 h-12 text-warm-gray mx-auto" />
          <h3 className="font-heading text-base font-bold text-charcoal">{tr("auto.72677460")}</h3>
          <p className="text-xs text-warm-gray">{tr("auto.5790733c")}</p>
        </div>
      ) : (
        <div className="bg-surface dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="w-full text-right text-xs">
              <thead>
                <tr className="bg-ivory dark:bg-slate-800/80 text-warm-gray font-medium border-b border-slate-200">
                  <th className="py-3.5 px-6">{tr("auto.400ad6a7")}</th>
                  <th className="py-3.5 px-6">{tr("auto.cd35d873")}</th>
                  <th className="py-3.5 px-6">{tr("auto.4ea6e4d5")}</th>
                  <th className="py-3.5 px-6">{tr("auto.0783cc43")}</th>
                  <th className="py-3.5 px-6">{tr("auto.d6370401")}</th>
                  <th className="py-3.5 px-6 text-center">{tr("auto.732b0b6a")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-charcoal dark:text-slate-200">
                {filteredCoupons.map((coupon) => (
                  <tr key={coupon.id} className="hover:bg-ivory/60 transition-colors">
                    <td className="py-3.5 px-6 font-mono font-bold text-charcoal dark:text-white">
                      <span className="bg-ivory text-charcoal border border-slate-200 px-3 py-1 rounded-lg">
                        {coupon.code}
                      </span>
                    </td>

                    <td className="py-3.5 px-6 font-bold text-charcoal">
                      {coupon.type === "PERCENTAGE" ? (
                        <span>
                          {coupon.value}
                          {tr("auto.26b17562")}
                        </span>
                      ) : (
                        <span>
                          {coupon.value} {tr("auto.5c54bb48")}
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-6 text-warm-gray">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>
                          {coupon.expiresAt
                            ? new Date(coupon.expiresAt).toLocaleDateString(locale())
                            : tr("auto.b2c702e7")}
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-6 text-warm-gray">
                      <div className="flex items-center gap-1">
                        <Hash className="w-3.5 h-3.5" />
                        <span>
                          {coupon.usedCount} {coupon.usageLimit ? `/ ${coupon.usageLimit}` : tr("auto.c28a7db3")}
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-6">
                      <StatusBadge
                        status={coupon.isActive ? "active" : "inactive"}
                        label={coupon.isActive ? tr("auto.89a4c18a") : tr("auto.bafc4458")}
                      />
                    </td>

                    <td className="py-3.5 px-6">
                      <div className="flex items-center justify-center gap-2">
                        {hasPermission("coupons.edit") && (
                          <button
                            onClick={() => handleToggleStatus(coupon)}
                            disabled={togglingId === coupon.id}
                            className="btn-secondary text-xs flex items-center gap-1 py-1 px-2.5"
                          >
                            <Power className="w-3.5 h-3.5" />
                            <span>{coupon.isActive ? tr("auto.0a390cb7") : tr("auto.c08b684f")}</span>
                          </button>
                        )}

                        {hasPermission("coupons.delete") && (
                          <button
                            onClick={() => setCouponToDelete(coupon)}
                            className="p-1.5 text-burgundy hover:bg-burgundy/10 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <CouponFormModal
        isOpen={isModalOpen}
        isLoading={isSubmitting}
        onSubmit={handleCreateCoupon}
        onClose={() => setIsModalOpen(false)}
      />

      <ConfirmationModal
        isOpen={!!couponToDelete}
        title={tr("auto.d7c3ea4e")}
        message={tr("auto.25d5f2c4", { v0: couponToDelete?.code })}
        confirmText={tr("auto.ec954e56")}
        cancelText={tr("auto.e776b020")}
        isLoading={isDeleting}
        onConfirm={handleDeleteCoupon}
        onClose={() => setCouponToDelete(null)}
      />
    </div>
  );
};

export default CouponsPage;
