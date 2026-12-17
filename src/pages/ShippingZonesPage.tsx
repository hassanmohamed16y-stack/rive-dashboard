import React, { useState, useEffect, useCallback } from "react";
import { parseMoneyInput } from "../utils/numberInput";
import {
  Truck,
  Plus,
  Search,
  RefreshCw,
  Edit2,
  X,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  MapPin,
  Banknote,
  Clock,
  Power,
  Trash2,
} from "lucide-react";
import {
  getAdminShippingZones,
  createShippingZone,
  updateShippingZone,
  deactivateShippingZone,
  deleteShippingZone,
  type ShippingZone,
  type ShippingZoneInput,
} from "../api/shippingZonesApi";
import { useToast } from "../components/Toast";
import { tr } from "../i18n/tr";
import { useRole } from "../context/RoleContext";
import ConfirmationModal from "../components/ConfirmationModal";

export const ShippingZonesPage: React.FC = () => {
  const { hasPermission } = useRole();
  const { showSuccess, showError } = useToast();

  const [zones, setZones] = useState<ShippingZone[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState<string>("");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [zoneToEdit, setZoneToEdit] = useState<ShippingZone | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Form fields
  const [cityLabel, setCityLabel] = useState<string>("");
  const [price, setPrice] = useState<string>("50");
  const [estimatedDays, setEstimatedDays] = useState<string>("3");
  const [isActive, setIsActive] = useState<boolean>(true);
  const [sortOrder, setSortOrder] = useState<string>("0");
  const [togglingZoneId, setTogglingZoneId] = useState<string | null>(null);
  const [zoneToDelete, setZoneToDelete] = useState<ShippingZone | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const loadShippingZones = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const list = await getAdminShippingZones();
      setZones(list);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.dcbc0ee7");
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShippingZones();
  }, [loadShippingZones]);

  const handleOpenAddModal = () => {
    setZoneToEdit(null);
    setCityLabel("");
    setPrice("50");
    setEstimatedDays("3");
    setIsActive(true);
    setSortOrder("0");
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (zone: ShippingZone) => {
    setZoneToEdit(zone);
    setCityLabel(zone.cityLabel || "");
    setPrice(String(zone.price ?? 0));
    setEstimatedDays(zone.estimatedDays !== undefined && zone.estimatedDays !== null ? String(zone.estimatedDays) : "");
    setIsActive(zone.isActive ?? true);
    setSortOrder(String(zone.sortOrder ?? 0));
    setIsModalOpen(true);
  };

  const handleToggleActivate = async (zone: ShippingZone) => {
    setTogglingZoneId(zone.id);
    try {
      if (zone.isActive) {
        await deactivateShippingZone(zone.id);
        showSuccess(tr("auto.174f8489", { v0: zone.cityLabel }));
      } else {
        await updateShippingZone(zone.id, { isActive: true });
        showSuccess(tr("auto.51a8d2d7", { v0: zone.cityLabel }));
      }
      loadShippingZones();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.6f7087ae");
      showError(msg);
    } finally {
      setTogglingZoneId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!zoneToDelete) return;
    setIsDeleting(true);
    try {
      await deleteShippingZone(zoneToDelete.id);
      showSuccess(tr("shippingZones.deleteSuccess", { name: zoneToDelete.cityLabel }));
      setZoneToDelete(null);
      loadShippingZones();
    } catch (err: unknown) {
      showError(err instanceof Error ? err.message : tr("auto.6f7087ae"));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityLabel.trim()) {
      showError(tr("auto.093925b8"));
      return;
    }

    const numPrice = parseMoneyInput(price) ?? NaN; // P2d-14: "" / "1e999" / "12abc" are not prices
    if (isNaN(numPrice)) {
      showError(tr("auto.1490f7b1"));
      return;
    }

    let parsedEstimatedDays: number | undefined = undefined;
    if (estimatedDays.trim() !== "") {
      const numDays = Number(estimatedDays);
      if (isNaN(numDays) || numDays < 0 || !Number.isInteger(numDays)) {
        showError(tr("auto.58356ae9"));
        return;
      }
      parsedEstimatedDays = numDays;
    }

    setIsSaving(true);

    const payload: ShippingZoneInput = {
      cityLabel: cityLabel.trim(),
      price: numPrice,
      estimatedDays: parsedEstimatedDays,
      isActive,
      sortOrder: Number(sortOrder) || 0,
    };

    try {
      if (zoneToEdit) {
        await updateShippingZone(zoneToEdit.id, payload);
        showSuccess(tr("auto.53aa5fb2"));
      } else {
        await createShippingZone(payload);
        showSuccess(tr("auto.f2d3bf3a"));
      }
      setIsModalOpen(false);
      loadShippingZones();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.59a291ef");
      showError(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const filteredZones = zones.filter((z) => {
    const term = searchTerm.toLowerCase();
    return z.cityLabel?.toLowerCase().includes(term);
  });

  return (
    <div className="space-y-6 text-[#5A3E2B] dark:text-[#F3EDE7]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold flex items-center gap-2">
            <Truck className="w-7 h-7 text-[#C9A27E]" />
            <span>{tr("auto.3a0a2201")}</span>
          </h1>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-1">{tr("auto.a9855168")}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadShippingZones}
            className="p-2.5 bg-[#FFFBF7] dark:bg-[#27201B] border border-[#EFE5DC] dark:border-slate-800 hover:bg-[#F5EBE1] text-[#5A3E2B] dark:text-[#F3EDE7] rounded-full transition-all"
            title={tr("auto.bfa05035")}
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>

          {hasPermission("zones.create") && (
            <button onClick={handleOpenAddModal} className="btn-primary text-xs flex items-center gap-2">
              <Plus className="w-4 h-4" />
              <span>{tr("auto.e928d3cc")}</span>
            </button>
          )}
        </div>
      </div>

      {/* Search & Filter */}
      <div className="bg-[#FFFBF7] dark:bg-[#27201B] p-4 rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#786556] absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={tr("auto.e5d707a2")}
            className="w-full pr-10 pl-4 py-2 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-[#C9A27E]"
          />
        </div>
        <span className="text-xs font-semibold text-[#786556]">
          {tr("auto.132f9faf")} {filteredZones.length}
        </span>
      </div>

      {/* Content State */}
      {isLoading ? (
        <div className="py-16 text-center text-[#786556] space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#C9A27E]" />
          <p className="text-xs font-semibold">{tr("auto.0551275e")}</p>
        </div>
      ) : error ? (
        <div className="p-6 bg-[#A94438]/10 border border-[#A94438]/30 rounded-[24px] text-[#A94438] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <span className="text-xs font-semibold">{error}</span>
          </div>
          <button onClick={loadShippingZones} className="btn-primary text-xs">
            {tr("auto.2e47b5f2")}
          </button>
        </div>
      ) : filteredZones.length === 0 ? (
        <div className="py-16 bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 text-center space-y-3">
          <Truck className="w-10 h-10 text-[#C9A27E] mx-auto opacity-50" />
          <p className="text-sm font-bold">{tr("auto.7627c4da")}</p>
          <p className="text-xs text-[#786556]">{tr("auto.e8555869")}</p>
        </div>
      ) : (
        <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] overflow-hidden">
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="w-full text-right text-xs">
              <thead className="bg-[#F5EBE1] dark:bg-[#342B23] text-[#786556] dark:text-[#B3A294] font-semibold border-b border-[#EFE5DC] dark:border-slate-800">
                <tr>
                  <th className="p-3.5">{tr("auto.89b68742")}</th>
                  <th className="p-3.5">{tr("auto.fe713994")}</th>
                  <th className="p-3.5">{tr("auto.77a15df8")}</th>
                  <th className="p-3.5">{tr("auto.fa4bbba3")}</th>
                  <th className="p-3.5">{tr("auto.75e4cbc4")}</th>
                  <th className="p-3.5 text-center">{tr("auto.8edfb81a")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE5DC]/60 dark:divide-slate-800">
                {filteredZones.map((zone) => {
                  const isToggling = togglingZoneId === zone.id;

                  return (
                    <tr key={zone.id} className="hover:bg-[#F5EBE1]/40 dark:hover:bg-[#342B23]/40 transition-colors">
                      <td className="p-3.5 font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">
                        <div className="flex items-center gap-2">
                          <MapPin className="w-4 h-4 text-[#C9A27E]" />
                          <span>{zone.cityLabel}</span>
                        </div>
                      </td>
                      <td className="p-3.5 font-bold text-[#5E8C6A]">
                        {zone.price > 0 ? tr("auto.be84eff7", { v0: zone.price }) : tr("auto.67c20675")}
                      </td>
                      <td className="p-3.5 font-semibold text-[#786556]">
                        {zone.estimatedDays !== undefined && zone.estimatedDays !== null
                          ? tr("auto.e8259310", { v0: zone.estimatedDays })
                          : tr("auto.b2c702e7")}
                      </td>
                      <td className="p-3.5 font-semibold">{zone.sortOrder ?? 0}</td>
                      <td className="p-3.5">
                        <button
                          onClick={() => handleToggleActivate(zone)}
                          disabled={isToggling}
                          className={`px-3 py-1 rounded-full text-[10px] font-bold flex items-center gap-1.5 transition-colors ${
                            zone.isActive !== false
                              ? "bg-[#5E8C6A]/15 text-[#5E8C6A] hover:bg-[#5E8C6A]/25"
                              : "bg-[#A94438]/15 text-[#A94438] hover:bg-[#A94438]/25"
                          }`}
                        >
                          {isToggling ? <Loader2 className="w-3 h-3 animate-spin" /> : <Power className="w-3 h-3" />}
                          <span>{zone.isActive !== false ? tr("auto.c9734087") : tr("auto.7ac8f21e")}</span>
                        </button>
                      </td>
                      <td className="p-3.5 text-center">
                        {hasPermission("zones.edit") && (
                          <button
                            onClick={() => handleOpenEditModal(zone)}
                            className="p-1.5 text-[#5B7A94] hover:bg-[#5B7A94]/10 rounded-lg transition-colors"
                            title={tr("auto.29a85387")}
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                        {hasPermission("zones.delete") && (
                          <button
                            onClick={() => setZoneToDelete(zone)}
                            className="p-1.5 text-[#A94438] hover:bg-[#A94438]/10 rounded-lg transition-colors"
                            title={tr("shippingZones.delete")}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[28px] shadow-xl max-w-md w-full p-6 border border-[#EFE5DC] dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#EFE5DC] dark:border-slate-800">
              <h3 className="font-heading font-bold text-base">
                {zoneToEdit ? tr("auto.df156f70") : tr("auto.e928d3cc")}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-[#786556] hover:text-[#5A3E2B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitModal} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold mb-1">{tr("auto.582d2b7f")}</label>
                <input
                  type="text"
                  value={cityLabel}
                  onChange={(e) => setCityLabel(e.target.value)}
                  aria-label={tr("auto.582d2b7f")}
                  className="w-full px-3.5 py-2.5 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-[#C9A27E]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">{tr("auto.18ae3cd1")}</label>
                  <div className="relative">
                    <Banknote className="w-4 h-4 text-[#786556] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder="50"
                      className="w-full pr-9 pl-3 py-2 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs font-bold focus:outline-none focus:border-[#C9A27E]"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold mb-1">{tr("auto.1195765f")}</label>
                  <div className="relative">
                    <Clock className="w-4 h-4 text-[#786556] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={estimatedDays}
                      onChange={(e) => setEstimatedDays(e.target.value)}
                      placeholder="3"
                      className="w-full pr-9 pl-3 py-2 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-[#C9A27E]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">{tr("auto.fa4bbba3")}</label>
                <input
                  type="number"
                  min="0"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  placeholder="0"
                  className="w-full px-3.5 py-2 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-[#C9A27E]"
                />
              </div>

              <div className="flex items-center pt-2">
                <label className="flex items-center gap-2 cursor-pointer font-bold">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#C9A27E]"
                  />
                  <span>{tr("auto.88c9107c")}</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#EFE5DC] dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSaving}
                  className="btn-secondary text-xs"
                >
                  {tr("auto.e776b020")}
                </button>
                <button type="submit" disabled={isSaving} className="btn-primary text-xs flex items-center gap-2">
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>{tr("auto.15e3b1e5")}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={Boolean(zoneToDelete)}
        onClose={() => setZoneToDelete(null)}
        onConfirm={handleConfirmDelete}
        title={tr("shippingZones.deleteConfirmTitle")}
        message={tr("shippingZones.deleteConfirmMessage", { name: zoneToDelete?.cityLabel ?? "" })}
        confirmText={tr("shippingZones.delete")}
        isLoading={isDeleting}
      />
    </div>
  );
};

export default ShippingZonesPage;
