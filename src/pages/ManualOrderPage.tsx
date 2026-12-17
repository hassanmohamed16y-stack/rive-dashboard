import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Trash2, Plus, ClipboardList } from "lucide-react";
import { useToast } from "../components/Toast";
import { useRole } from "../context/RoleContext";
import { createManualOrder, type ManualOrderChannel } from "../api/ordersApi";
import { getProducts, type Product, type ProductVariant } from "../api/productsApi";

export const CHANNEL_OPTIONS: { value: ManualOrderChannel; label: string }[] = [
  { value: "WHATSAPP", label: "واتساب" },
  { value: "INSTAGRAM", label: "انستجرام" },
  { value: "FACEBOOK", label: "فيسبوك" },
  { value: "TIKTOK", label: "تيك توك" },
  { value: "PHONE", label: "مكالمة تليفون" },
  { value: "STORE", label: "بيع مباشر / محل" },
  { value: "OTHER", label: "أخرى" },
];

interface Line {
  variantId: string;
  label: string;
  unitPrice: number;
  stock: number;
  quantity: number;
}

const variantLabel = (p: Product, v: ProductVariant) =>
  [p.name, v.colorName || v.color, v.size].filter(Boolean).join(" - ");

export const calcManualTotals = (lines: Line[], discount: number, shippingFee: number) => {
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const appliedDiscount = Math.min(Math.max(discount, 0), subtotal);
  return { subtotal, appliedDiscount, total: subtotal - appliedDiscount + Math.max(shippingFee, 0) };
};

const inputCls =
  "w-full rounded-lg border border-[#E7DDD3] dark:border-[#3A3028] bg-white dark:bg-[#1F1913] px-3 py-2 text-sm";

const ManualOrderPage: React.FC = () => {
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();
  const { hasPermission } = useRole();

  const [channel, setChannel] = useState<ManualOrderChannel>("WHATSAPP");
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [shippingFee, setShippingFee] = useState("0");
  const [discount, setDiscount] = useState("0");
  const [paid, setPaid] = useState(false);
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<Product[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!search.trim()) {
      setResults([]);
      return;
    }
    const handle = setTimeout(async () => {
      try {
        const res = await getProducts(1, 8, { search: search.trim(), status: "ACTIVE" });
        setResults(res.items);
      } catch {
        setResults([]);
      }
    }, 300);
    return () => clearTimeout(handle);
  }, [search]);

  if (!hasPermission("orders.create")) {
    return <div className="p-6 text-sm">مفيش عندك صلاحية تسجيل طلب يدوي.</div>;
  }

  const addVariant = (p: Product, v: ProductVariant) => {
    if (!v.id) return;
    setLines((prev) => {
      if (prev.some((l) => l.variantId === v.id)) return prev;
      return [
        ...prev,
        {
          variantId: v.id as string,
          label: variantLabel(p, v),
          unitPrice: Number(v.price),
          stock: Number(v.stock ?? v.quantity ?? 0),
          quantity: 1,
        },
      ];
    });
  };

  const totals = calcManualTotals(lines, Number(discount) || 0, Number(shippingFee) || 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lines.length === 0) {
      showError("ضيف منتج واحد على الأقل");
      return;
    }
    setSaving(true);
    try {
      const order = await createManualOrder({
        channel,
        customerName: customerName.trim(),
        shippingPhone: phone.trim(),
        shippingAddress: address.trim() || undefined,
        shippingCity: city.trim() || undefined,
        shippingFee: Number(shippingFee) || 0,
        discount: Number(discount) || 0,
        paid: paid && hasPermission("orders.confirm_payment"),
        notes: notes.trim() || undefined,
        items: lines.map((l) => ({ productVariantId: l.variantId, quantity: l.quantity })),
      });
      showSuccess("تم تسجيل الطلب");
      navigate(`/dashboard/orders/${order.id}`);
    } catch (err) {
      showError(err instanceof Error ? err.message : "تعذر تسجيل الطلب");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5 max-w-3xl">
      <h1 className="font-heading text-2xl font-bold flex items-center gap-2">
        <ClipboardList className="w-7 h-7 text-[#C9A27E]" />
        طلب يدوي (بيع خارج الموقع)
      </h1>

      <section className="card p-4 space-y-3">
        <label className="block text-sm">
          البيع جه منين؟
          <select
            className={inputCls}
            value={channel}
            onChange={(e) => setChannel(e.target.value as ManualOrderChannel)}
          >
            {CHANNEL_OPTIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block text-sm">
            اسم العميلة
            <input
              className={inputCls}
              required
              minLength={2}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            رقم الموبايل
            <input
              className={inputCls}
              required
              dir="ltr"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            المحافظة / المدينة
            <input className={inputCls} value={city} onChange={(e) => setCity(e.target.value)} />
          </label>
          <label className="block text-sm">
            العنوان
            <input className={inputCls} value={address} onChange={(e) => setAddress(e.target.value)} />
          </label>
        </div>
      </section>

      <section className="card p-4 space-y-3">
        <div className="relative">
          <Search className="absolute right-3 top-2.5 w-4 h-4 text-[#786556]" />
          <input
            className={`${inputCls} pr-9`}
            placeholder="دوري على منتج بالاسم"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {results.length > 0 && (
          <ul className="border border-[#E7DDD3] dark:border-[#3A3028] rounded-lg divide-y divide-[#E7DDD3] dark:divide-[#3A3028]">
            {results.flatMap((p) =>
              (p.variants ?? []).map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span>
                    {variantLabel(p, v)} — {Number(v.price)} ج — متاح {Number(v.stock ?? v.quantity ?? 0)}
                  </span>
                  <button
                    type="button"
                    className="btn-secondary text-xs flex items-center gap-1"
                    onClick={() => addVariant(p, v)}
                  >
                    <Plus className="w-3 h-3" /> إضافة
                  </button>
                </li>
              )),
            )}
          </ul>
        )}
        {lines.length > 0 && (
          <table className="w-full text-sm">
            <tbody>
              {lines.map((l) => (
                <tr key={l.variantId} className="border-t border-[#E7DDD3] dark:border-[#3A3028]">
                  <td className="py-2">{l.label}</td>
                  <td className="py-2">{l.unitPrice} ج</td>
                  <td className="py-2 w-20">
                    <input
                      type="number"
                      min={1}
                      max={Math.min(50, Math.max(l.stock, 1))}
                      className={inputCls}
                      value={l.quantity}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((x) =>
                            x.variantId === l.variantId
                              ? {
                                  ...x,
                                  quantity: Math.min(
                                    Math.max(1, Math.floor(Number(e.target.value)) || 1),
                                    x.stock > 0 ? x.stock : 1000,
                                  ),
                                }
                              : x,
                          ),
                        )
                      }
                    />
                  </td>
                  <td className="py-2">
                    <button
                      type="button"
                      aria-label="حذف"
                      onClick={() => setLines((prev) => prev.filter((x) => x.variantId !== l.variantId))}
                    >
                      <Trash2 className="w-4 h-4 text-red-600" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card p-4 space-y-3">
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block text-sm">
            مصاريف الشحن (ج)
            <input
              className={inputCls}
              type="number"
              min={0}
              step="0.01"
              value={shippingFee}
              onChange={(e) => setShippingFee(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            الخصم (ج)
            <input
              className={inputCls}
              type="number"
              min={0}
              step="0.01"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
            />
          </label>
        </div>
        {hasPermission("orders.confirm_payment") && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
            الفلوس اتدفعت خلاص (لو مش مدفوع هيتحصل عند الاستلام)
          </label>
        )}
        <label className="block text-sm">
          ملاحظات
          <textarea
            className={inputCls}
            rows={2}
            maxLength={500}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <div className="text-sm space-y-1" data-testid="manual-totals">
          <div>إجمالي المنتجات: {totals.subtotal} ج</div>
          <div>الخصم: {totals.appliedDiscount} ج</div>
          <div className="font-bold">الإجمالي: {totals.total} ج</div>
        </div>
      </section>

      <button type="submit" disabled={saving} className="btn-primary">
        {saving ? "جاري الحفظ..." : "تسجيل الطلب"}
      </button>
    </form>
  );
};

export default ManualOrderPage;
