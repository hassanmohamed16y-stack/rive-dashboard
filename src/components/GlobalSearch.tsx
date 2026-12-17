import React, { useState, useEffect, useRef } from "react";
import { Search, X, Package, ShoppingCart, Tag, ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { getProducts, type Product } from "../api/productsApi";
import { getOrders, type Order } from "../api/ordersApi";
import { getCoupons, type Coupon } from "../api/couponsApi";
import { isValidImageUrl } from "../utils/urlUtils";
import { tr } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";
import { useRole } from "../context/RoleContext";

export const GlobalSearch: React.FC = () => {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const latestRequest = useRef(0);
  const navigate = useNavigate();
  const { hasPermission } = useRole();
  const canViewOrders = hasPermission("orders.view");

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleSearch = async (searchTerm: string) => {
    setQuery(searchTerm);

    if (searchTerm.trim().length < 2) {
      setProducts([]);
      setOrders([]);
      setCoupons([]);
      setIsOpen(false);
      return;
    }

    setLoading(true);
    setIsOpen(true);
    const myRequest = ++latestRequest.current; // P2d-16: an older, slower answer must not overwrite a newer one

    try {
      const lowerSearch = searchTerm.toLowerCase();

      // P2d-16: one source failing (e.g. 403 on coupons) must not empty the other results
      const [productsSet, ordersSet, couponsSet] = await Promise.allSettled([
        getProducts(1, 10),
        // orders need orders.view; without it the search just has no orders (P4-NEW-7)
        canViewOrders ? getOrders({ search: searchTerm }) : Promise.resolve({ orders: [] as Order[] }),
        getCoupons(),
      ]);
      if (myRequest !== latestRequest.current) return;
      const productsRes = productsSet.status === "fulfilled" ? productsSet.value : { products: [] as Product[] };
      const ordersRes = ordersSet.status === "fulfilled" ? ordersSet.value : { orders: [] as Order[] };
      const couponsRes = couponsSet.status === "fulfilled" ? couponsSet.value : { coupons: [] as Coupon[] };

      const filteredProducts = (productsRes.products || []).filter(
        (p) =>
          p.name.toLowerCase().includes(lowerSearch) || (p.category && p.category.toLowerCase().includes(lowerSearch)),
      );

      setProducts(filteredProducts.slice(0, 3));
      setOrders((ordersRes.orders || []).slice(0, 3));

      const filteredCoupons = (couponsRes.coupons || [])
        .filter((c) => c.code.toLowerCase().includes(lowerSearch))
        .slice(0, 3);
      setCoupons(filteredCoupons);
    } catch (err) {
      console.error("خطأ أثناء البحث العام:", logSafe(err));
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setQuery("");
    setIsOpen(false);
  };

  const hasResults = products.length > 0 || orders.length > 0 || coupons.length > 0;

  return (
    <div className="relative w-full max-w-md">
      <div className="relative">
        <Search className="w-4 h-4 text-[#786556] dark:text-[#B3A294] absolute start-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => handleSearch(e.target.value)}
          onFocus={() => query.trim().length >= 2 && setIsOpen(true)}
          placeholder={t("search.placeholder")}
          className="w-full ps-10 pe-16 py-2 bg-[#F5EBE1] dark:bg-[#342B23] border border-[#EFE5DC] dark:border-slate-700/80 text-[#5A3E2B] dark:text-[#F3EDE7] placeholder-[#786556]/70 dark:placeholder-[#B3A294]/70 text-xs sm:text-sm rounded-full focus:outline-none focus:border-[#C9A27E] shadow-inner transition-all"
        />

        {query ? (
          <button
            onClick={handleClear}
            className="absolute end-3.5 top-1/2 -translate-y-1/2 text-[#786556] hover:text-[#5A3E2B] dark:hover:text-[#F3EDE7] p-1"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <kbd className="hidden sm:inline-flex items-center gap-0.5 absolute end-3.5 top-1/2 -translate-y-1/2 px-2 py-0.5 text-[10px] font-mono font-semibold text-[#786556] dark:text-[#B3A294] bg-[#FFFBF7] dark:bg-[#27201B] border border-[#EFE5DC] dark:border-slate-700 rounded-md pointer-events-none">
            Ctrl K
          </kbd>
        )}
      </div>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />

          <div className="absolute start-0 end-0 top-full mt-2 bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC] dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.12)] z-50 overflow-hidden max-h-[80vh] overflow-y-auto text-xs">
            <div className="p-3 bg-[#F5EBE1] dark:bg-[#342B23] border-b border-[#EFE5DC] dark:border-slate-800 flex items-center justify-between">
              <span className="font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">{t("search.quickResults")}</span>
              {loading && (
                <span className="text-[11px] text-[#786556] dark:text-[#B3A294] font-semibold animate-pulse">
                  {t("common.loading")}
                </span>
              )}
            </div>

            {!loading && !hasResults && (
              <div className="p-6 text-center text-[#786556] dark:text-[#B3A294]">
                {t("search.noResults", { query })}
              </div>
            )}

            {!loading && hasResults && (
              <div className="divide-y divide-[#EFE5DC]/60 dark:divide-slate-800">
                {products.length > 0 && (
                  <div className="p-2">
                    <div className="px-3 py-1 text-[11px] font-bold text-[#786556] dark:text-[#B3A294] flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5" />
                      <span>{t("search.products")}</span>
                    </div>
                    {products.map((p) => {
                      const imgUrl = p.imageUrl || p.image || "";
                      const isImgValid = isValidImageUrl(imgUrl);

                      return (
                        <button
                          key={p.id}
                          onClick={() => {
                            setIsOpen(false);
                            navigate("/dashboard/products");
                          }}
                          className="w-full flex items-center justify-between p-2.5 rounded-2xl hover:bg-[#F5EBE1]/60 dark:hover:bg-[#342B23] text-start transition-colors group"
                        >
                          <div className="flex items-center gap-3 overflow-hidden">
                            {isImgValid ? (
                              /* snyk:ignore DOM-based Cross-site Scripting (XSS) - sanitized via isValidImageUrl */
                              <img
                                src={imgUrl}
                                alt={p.name}
                                className="w-8 h-8 rounded-xl object-cover border border-[#EFE5DC] dark:border-slate-700 shrink-0"
                              />
                            ) : (
                              <Package className="w-8 h-8 p-1.5 bg-[#F5EBE1] dark:bg-[#342B23] text-[#786556] dark:text-[#B3A294] rounded-xl border border-[#EFE5DC] dark:border-slate-700 shrink-0" />
                            )}
                            <div className="truncate">
                              <h4 className="font-bold text-[#5A3E2B] dark:text-[#F3EDE7] group-hover:text-[#C9A27E] truncate">
                                {p.name}
                              </h4>
                              <p className="text-[11px] text-[#786556] dark:text-[#B3A294]">
                                {t("search.price")} {p.price}
                              </p>
                            </div>
                          </div>
                          <ArrowRight className="w-4 h-4 text-[#786556] dark:text-[#B3A294] rtl:rotate-180 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}

                {orders.length > 0 && (
                  <div className="p-2">
                    <div className="px-3 py-1 text-[11px] font-bold text-[#786556] dark:text-[#B3A294] flex items-center gap-1.5">
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>{t("search.orders")}</span>
                    </div>
                    {orders.map((o) => (
                      <button
                        key={o.id}
                        onClick={() => {
                          setIsOpen(false);
                          navigate(`/dashboard/orders/${o.id}`);
                        }}
                        className="w-full flex items-center justify-between p-2.5 rounded-2xl hover:bg-[#F5EBE1]/60 dark:hover:bg-[#342B23] text-start transition-colors group"
                      >
                        <div>
                          <h4 className="font-bold text-[#5A3E2B] dark:text-[#F3EDE7] group-hover:text-[#C9A27E]">
                            {o.orderNumber || "-"} - {o.customerName || o.customer?.name || "-"}
                          </h4>
                          <p className="text-[11px] text-[#786556] dark:text-[#B3A294]">
                            {Number(o.totalAmount || 0)} {o.currency || tr("auto.5c54bb48")}
                          </p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#786556] dark:text-[#B3A294] rtl:rotate-180 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}

                {coupons.length > 0 && (
                  <div className="p-2">
                    <div className="px-3 py-1 text-[11px] font-bold text-[#786556] dark:text-[#B3A294] flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5" />
                      <span>{t("search.coupons")}</span>
                    </div>
                    {coupons.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          setIsOpen(false);
                          navigate("/dashboard/coupons");
                        }}
                        className="w-full flex items-center justify-between p-2.5 rounded-2xl hover:bg-[#F5EBE1]/60 dark:hover:bg-[#342B23] text-start transition-colors group"
                      >
                        <div>
                          <h4 className="font-bold font-mono text-[#5A3E2B] dark:text-[#F3EDE7]">{c.code}</h4>
                          <p className="text-[11px] text-[#786556] dark:text-[#B3A294]">
                            {c.type === "PERCENTAGE" ? `${c.value}%` : `${c.value}`}
                          </p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#786556] dark:text-[#B3A294] rtl:rotate-180 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default GlobalSearch;
