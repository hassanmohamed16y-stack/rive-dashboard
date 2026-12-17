import React, { useState, useEffect, useCallback } from "react";
import {
  ShoppingCart,
  Search,
  RefreshCw,
  AlertTriangle,
  Loader2,
  Clock,
  User,
  ChevronRight,
  ChevronLeft,
  Package,
  MessageCircle,
} from "lucide-react";
import { whatsAppLink } from "../utils/whatsapp";
import { getAbandonedCarts, type AbandonedCart } from "../api/abandonedCartsApi";
import { formatDateDisplay, formatPriceDisplay } from "../utils/userUtils";
import { tr } from "../i18n/tr";

export const AbandonedCartsPage: React.FC = () => {
  const [carts, setCarts] = useState<AbandonedCart[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalCount, setTotalCount] = useState<number>(0);

  const [hoursInactive, setHoursInactive] = useState<number>(24);
  const [searchTerm, setSearchTerm] = useState<string>("");

  const loadCarts = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const inactivityMinutes = hoursInactive * 60;
      const res = await getAbandonedCarts(page, 10, inactivityMinutes);
      setCarts(res.carts || []);
      setTotalPages(res.totalPages || 1);
      setTotalCount(res.total || 0);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.e90a65ae");
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [page, hoursInactive]);

  useEffect(() => {
    loadCarts();
  }, [loadCarts]);

  const filteredCarts = carts.filter((cart) => {
    const term = searchTerm.toLowerCase();
    const custName = cart.customerName || "";
    const custEmail = cart.customerEmail || "";
    const custPhone = cart.customerPhone || "";
    const itemsText = (cart.items || []).map((i) => i.name || i.productName || "").join(" ");

    return (
      custName.toLowerCase().includes(term) ||
      custEmail.toLowerCase().includes(term) ||
      custPhone.toLowerCase().includes(term) ||
      itemsText.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6 text-[#5A3E2B] dark:text-[#F3EDE7]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold flex items-center gap-2">
            <ShoppingCart className="w-7 h-7 text-[#C9A27E]" />
            <span>{tr("auto.4acb148a")}</span>
          </h1>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-1">{tr("auto.4bfe7a4e")}</p>
        </div>

        <button
          onClick={loadCarts}
          className="p-2.5 bg-[#FFFBF7] dark:bg-[#27201B] border border-[#EFE5DC] dark:border-slate-800 hover:bg-[#F5EBE1] text-[#5A3E2B] dark:text-[#F3EDE7] rounded-full transition-all self-start sm:self-auto"
          title={tr("auto.bfa05035")}
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-[#FFFBF7] dark:bg-[#27201B] p-4 rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2 w-full md:w-auto">
          <Clock className="w-4 h-4 text-[#C9A27E] shrink-0" />
          <span className="text-xs font-bold shrink-0">{tr("auto.6f07741d")}</span>
          <select
            aria-label={tr("a11y.cartsHours")}
            value={hoursInactive}
            onChange={(e) => {
              setHoursInactive(Number(e.target.value));
              setPage(1);
            }}
            className="px-3 py-1.5 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs font-bold focus:outline-none focus:border-[#C9A27E]"
          >
            <option value={0.5}>{tr("auto.5bf99dbb")}</option>
            <option value={12}>{tr("auto.0043722c")}</option>
            <option value={24}>{tr("auto.761ec6ec")}</option>
            <option value={48}>{tr("auto.82388876")}</option>
            <option value={72}>{tr("auto.4f77ed28")}</option>
          </select>
        </div>

        <div className="relative flex-1 max-w-md w-full">
          <Search className="w-4 h-4 text-[#786556] absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={tr("auto.6f7c6ba4")}
            className="w-full pr-10 pl-4 py-2 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-[#C9A27E]"
          />
        </div>

        <span className="text-xs font-semibold text-[#786556] shrink-0">
          {tr("auto.3434e5f3")} {totalCount}
        </span>
      </div>

      {/* Content State */}
      {isLoading ? (
        <div className="py-16 text-center text-[#786556] space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#C9A27E]" />
          <p className="text-xs font-semibold">{tr("auto.cd69159e")}</p>
        </div>
      ) : error ? (
        <div className="p-6 bg-[#A94438]/10 border border-[#A94438]/30 rounded-[24px] text-[#A94438] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <span className="text-xs font-semibold">{error}</span>
          </div>
          <button onClick={loadCarts} className="btn-primary text-xs">
            {tr("auto.2e47b5f2")}
          </button>
        </div>
      ) : filteredCarts.length === 0 ? (
        <div className="py-16 bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 text-center space-y-3">
          <ShoppingCart className="w-10 h-10 text-[#C9A27E] mx-auto opacity-50" />
          <p className="text-sm font-bold">{tr("auto.8f8824c9")}</p>
          <p className="text-xs text-[#786556]">{tr("auto.6dcb7faf")}</p>
        </div>
      ) : (
        <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/60 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] overflow-hidden">
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="w-full text-right text-xs">
              <thead className="bg-[#F5EBE1] dark:bg-[#342B23] text-[#786556] dark:text-[#B3A294] font-semibold border-b border-[#EFE5DC] dark:border-slate-800">
                <tr>
                  <th className="p-3.5">{tr("auto.e459c02c")}</th>
                  <th className="p-3.5">{tr("auto.287ba586")}</th>
                  <th className="p-3.5">{tr("auto.b6304074")}</th>
                  <th className="p-3.5">{tr("auto.bdaabc8f")}</th>
                  <th className="p-3.5">{tr("auto.126eeb88")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE5DC]/60 dark:divide-slate-800">
                {filteredCarts.map((cart) => {
                  const items = cart.items || [];
                  const totalItemsCount = items.reduce((sum, i) => sum + (i.quantity || 1), 0);
                  const totalVal =
                    cart.totalAmount ??
                    cart.subtotal ??
                    items.reduce((sum, i) => sum + (i.price || 0) * (i.quantity || 1), 0);

                  const custName = cart.customerName || tr("auto.933ff018");
                  const custEmail = cart.customerEmail || cart.customerPhone || tr("auto.85677f0c");

                  return (
                    <tr key={cart.id} className="hover:bg-[#F5EBE1]/40 dark:hover:bg-[#342B23]/40 transition-colors">
                      <td className="p-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-[#C9A27E]/15 text-[#5A3E2B] dark:text-[#C9A27E] flex items-center justify-center font-bold">
                            <User className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-bold text-[#5A3E2B] dark:text-[#F3EDE7] block">{custName}</span>
                            <span className="text-[10px] text-[#786556] block">{custEmail}</span>
                          </div>
                          {whatsAppLink(cart.customerPhone) && (
                            <a
                              href={
                                whatsAppLink(
                                  cart.customerPhone,
                                  tr("appCustomers.cartMessage", { name: cart.customerName || "" }),
                                ) ?? undefined
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={tr("appStock.whatsapp")}
                              title={tr("appStock.whatsapp")}
                              className="ms-auto p-2 rounded-full bg-[#5E8C6A]/10 text-[#5E8C6A] hover:bg-[#5E8C6A]/20"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="p-3.5 max-w-sm">
                        <div className="space-y-1">
                          {items.slice(0, 3).map((item, idx) => (
                            <div
                              key={idx}
                              className="flex items-center gap-1.5 text-xs text-[#5A3E2B] dark:text-[#F3EDE7]"
                            >
                              <Package className="w-3.5 h-3.5 text-[#C9A27E] shrink-0" />
                              <span className="truncate">{item.name || item.productName || tr("auto.5401798d")}</span>
                              <span className="text-[10px] text-[#786556] font-mono">x{item.quantity || 1}</span>
                            </div>
                          ))}
                          {items.length > 3 && (
                            <span className="text-[10px] text-[#786556] font-bold block pt-0.5">
                              + {items.length - 3} {tr("auto.8679ae22")}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3.5 font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">
                        {totalItemsCount} {tr("auto.97e23208")}
                      </td>
                      <td className="p-3.5 font-bold text-[#5E8C6A]">
                        {formatPriceDisplay(totalVal)} {tr("auto.5c54bb48")}
                      </td>
                      <td className="p-3.5 text-[#786556] font-mono text-[11px]">
                        {formatDateDisplay(cart.lastActiveAt || cart.updatedAt || cart.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="p-4 bg-[#F5EBE1]/40 dark:bg-[#2A221C] border-t border-[#EFE5DC] dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="text-[#786556]">
                {tr("auto.6d9919fa")} {page} {tr("auto.aa7099e2")} {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(p - 1, 1))}
                  disabled={page === 1}
                  className="p-1.5 bg-[#FFFBF7] dark:bg-[#27201B] border border-[#EFE5DC] dark:border-slate-700 rounded-lg text-[#5A3E2B] dark:text-[#F3EDE7] disabled:opacity-40"
                  title={tr("auto.f42b4ef4")}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                  disabled={page === totalPages}
                  className="p-1.5 bg-[#FFFBF7] dark:bg-[#27201B] border border-[#EFE5DC] dark:border-slate-700 rounded-lg text-[#5A3E2B] dark:text-[#F3EDE7] disabled:opacity-40"
                  title={tr("auto.daebc81b")}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AbandonedCartsPage;
