import React, { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Minus, PackageSearch, Plus, ScanLine, Search } from "lucide-react";
import { lookupVariants, updateProductVariant, type VariantStockRow } from "../api/productsApi";
import BarcodeScanner, { isBarcodeScanSupported } from "../components/BarcodeScanner";
import ConfirmationModal from "../components/ConfirmationModal";
import { useToast } from "../components/Toast";
import { useRole } from "../context/RoleContext";

const card = "bg-surface dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs";

/** Quick stock from the phone: find a size by barcode / SKU / name and correct its stock (with confirmation). */
export const StockPage: React.FC = () => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useToast();
  const { hasPermission } = useRole();
  const canEdit = hasPermission("products.edit");
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<VariantStockRow[]>([]);
  const [draft, setDraft] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [confirm, setConfirm] = useState<VariantStockRow | null>(null);
  const [saving, setSaving] = useState(false);

  const search = useCallback(
    async (q: string) => {
      const term = q.trim();
      if (!term) return;
      setLoading(true);
      try {
        const found = await lookupVariants(term);
        setRows(found);
        setDraft({});
        setSearched(true);
      } catch {
        showError(t("appStock.searchFailed"));
      } finally {
        setLoading(false);
      }
    },
    [showError, t],
  );

  const onDetected = useCallback(
    (code: string) => {
      setScanning(false);
      setQuery(code);
      void search(code);
    },
    [search],
  );

  const change = (row: VariantStockRow, delta: number) =>
    setDraft((prev) => ({ ...prev, [row.variantId]: Math.max(0, (prev[row.variantId] ?? row.stock) + delta) }));

  const save = async () => {
    if (!confirm) return;
    const next = draft[confirm.variantId];
    if (next === undefined) return;
    setSaving(true);
    try {
      await updateProductVariant(confirm.productId, confirm.variantId, {
        expectedUpdatedAt: confirm.updatedAt,
        stock: next,
      });
      showSuccess(t("appStock.saved"));
      setConfirm(null);
      await search(query);
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      showError(status === 409 ? t("appStock.conflict") : t("appStock.saveFailed"));
      setConfirm(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className={card}>
        <h1 className="font-heading text-2xl font-bold text-charcoal dark:text-white flex items-center gap-2">
          <PackageSearch className="w-6 h-6 text-gold" /> {t("appStock.title")}
        </h1>
        <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">{t("appStock.subtitle")}</p>
        <form
          className="mt-4 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void search(query);
          }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("appStock.placeholder")}
            aria-label={t("appStock.placeholder")}
            className="flex-1 min-w-[180px] px-3 py-2.5 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-charcoal dark:text-white focus:outline-none focus:border-gold"
          />
          <button type="submit" className="btn-primary text-xs flex items-center gap-2" disabled={loading}>
            <Search className="w-4 h-4" /> {t("appStock.search")}
          </button>
          {isBarcodeScanSupported() && (
            <button
              type="button"
              className="btn-secondary text-xs flex items-center gap-2"
              onClick={() => setScanning(true)}
            >
              <ScanLine className="w-4 h-4" /> {t("appStock.scan")}
            </button>
          )}
        </form>
      </div>

      {searched && rows.length === 0 && !loading && (
        <p className="text-sm text-warm-gray dark:text-slate-400">{t("appStock.noResults")}</p>
      )}

      <ul className="space-y-3">
        {rows.map((row) => {
          const next = draft[row.variantId] ?? row.stock;
          const changed = next !== row.stock;
          return (
            <li
              key={row.variantId}
              data-testid="stock-row"
              className={`${card} !p-4 flex flex-wrap items-center gap-3`}
            >
              {row.colorHex && (
                <span
                  className="w-5 h-5 rounded-full border border-slate-300"
                  style={{ backgroundColor: row.colorHex }}
                  aria-hidden
                />
              )}
              <div className="flex-1 min-w-[160px]">
                <p className="text-sm font-bold text-charcoal dark:text-white">{row.productName}</p>
                <p className="text-[11px] text-warm-gray">
                  {row.sku}
                  {row.size ? ` · ${row.size}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {canEdit && (
                  <button
                    type="button"
                    aria-label={t("appStock.minus")}
                    className="p-2 rounded-full bg-ivory dark:bg-slate-800"
                    onClick={() => change(row, -1)}
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                )}
                <span
                  className={`min-w-10 text-center text-lg font-bold ${next === 0 ? "text-burgundy" : "text-charcoal dark:text-white"}`}
                  data-testid="stock-value"
                >
                  {next}
                </span>
                {canEdit && (
                  <button
                    type="button"
                    aria-label={t("appStock.plus")}
                    className="p-2 rounded-full bg-ivory dark:bg-slate-800"
                    onClick={() => change(row, 1)}
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                )}
              </div>
              {canEdit && changed && (
                <button type="button" className="btn-primary text-xs" onClick={() => setConfirm(row)}>
                  {t("appStock.save")}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {scanning && <BarcodeScanner onDetected={onDetected} onClose={() => setScanning(false)} />}

      <ConfirmationModal
        isOpen={confirm !== null}
        title={t("appStock.confirmTitle")}
        message={
          confirm
            ? t("appStock.confirmMessage", {
                name: `${confirm.productName} (${confirm.sku})`,
                from: confirm.stock,
                to: draft[confirm.variantId] ?? confirm.stock,
              })
            : ""
        }
        confirmText={t("appStock.save")}
        isLoading={saving}
        onConfirm={() => void save()}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
};

export default StockPage;
