import React from "react";
import { X, Layers, Package } from "lucide-react";
import type { Product } from "../api/productsApi";
import { formatCategoryDisplay, formatTextDisplay, formatPriceDisplay, formatImageDisplay } from "../utils/userUtils";
import { tr } from "../i18n/tr";

export interface ProductComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
}

export const ProductComparisonModal: React.FC<ProductComparisonModalProps> = ({ isOpen, onClose, products }) => {
  if (!isOpen || !Array.isArray(products) || products.length === 0) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-surface dark:bg-slate-900 rounded-2xl max-w-4xl w-full border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden flex flex-col max-h-[90vh] text-charcoal dark:text-slate-100">
        <div className="p-5 bg-ivory dark:bg-slate-800 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-charcoal text-gold flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-heading font-bold text-base text-charcoal dark:text-white">{tr("auto.a810348d")}</h3>
              <p className="text-xs text-warm-gray">
                {tr("auto.f31d6d0a")} {products.length} {tr("auto.206f7df4")}
              </p>
            </div>
          </div>

          <button onClick={onClose} className="p-1 rounded-lg text-warm-gray hover:text-charcoal transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-x-auto overflow-y-auto flex-1">
          <table className="w-full text-right text-xs border-collapse min-w-[600px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="p-3 bg-ivory text-warm-gray font-medium w-36">{tr("auto.7ff43cc5")}</th>
                {products.map((p) => {
                  const pId = formatTextDisplay(p.id);
                  const pName = formatTextDisplay(p.name, tr("auto.5401798d"));
                  const pUrl = formatImageDisplay(p.imageUrl || p.image || p.images?.[0]?.url);
                  return (
                    <th key={pId} className="p-3 font-bold text-charcoal dark:text-white text-center">
                      <div className="flex flex-col items-center gap-2">
                        {pUrl ? (
                          <img
                            src={pUrl}
                            alt={pName}
                            className="w-16 h-16 object-cover rounded-xl border border-slate-200"
                          />
                        ) : (
                          <div className="w-16 h-16 bg-ivory rounded-xl flex items-center justify-center text-warm-gray">
                            <Package className="w-8 h-8" />
                          </div>
                        )}
                        <span className="text-xs">{pName}</span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-charcoal">
              <tr>
                <td className="p-3 font-medium bg-ivory text-warm-gray">{tr("auto.b6aa0c7d")}</td>
                {products.map((p) => {
                  const pId = formatTextDisplay(p.id);
                  const priceVal = formatPriceDisplay(p.price);
                  return (
                    <td key={pId} className="p-3 text-center font-bold text-charcoal text-sm">
                      {priceVal} {tr("auto.5c54bb48")}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="p-3 font-medium bg-ivory text-warm-gray">{tr("auto.5d1490da")}</td>
                {products.map((p) => {
                  const pId = formatTextDisplay(p.id);
                  const stockVal = formatPriceDisplay(p.stock ?? p.quantity ?? 0);
                  return (
                    <td key={pId} className="p-3 text-center">
                      <span
                        className={`px-2.5 py-1 rounded-full font-bold text-xs ${
                          stockVal <= 5 ? "bg-burgundy/10 text-burgundy" : "bg-sage/10 text-sage"
                        }`}
                      >
                        {stockVal} {tr("auto.97e23208")}
                      </span>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="p-3 font-medium bg-ivory text-warm-gray">{tr("auto.6cb992d5")}</td>
                {products.map((p) => {
                  const pId = formatTextDisplay(p.id);
                  const catText = formatCategoryDisplay(p.category || p.categorySlug);
                  return (
                    <td key={pId} className="p-3 text-center font-medium">
                      {catText}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="p-3 font-medium bg-ivory text-warm-gray">{tr("auto.a9965b94")}</td>
                {products.map((p) => {
                  const pId = formatTextDisplay(p.id);
                  const descText = formatTextDisplay(p.description, tr("auto.e1744a46"));
                  return (
                    <td key={pId} className="p-3 text-center text-warm-gray text-[11px]">
                      {descText}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>

        <div className="p-4 bg-ivory border-t border-slate-100 flex justify-end">
          <button onClick={onClose} className="btn-primary text-xs">
            {tr("auto.2bc18dcf")}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProductComparisonModal;
