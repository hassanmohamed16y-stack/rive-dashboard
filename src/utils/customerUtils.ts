import type { Order } from "../api/ordersApi";
import { tr } from "../i18n/tr";

/**
 * أنواع تصنيفات العملاء
 */
export type CustomerCategoryKey = "vip" | "new" | "inactive" | "regular";

export interface CustomerCategoryInfo {
  key: CustomerCategoryKey;
  label: string;
  badgeBg: string;
  textColor: string;
  borderColor: string;
  iconName: "Crown" | "Sparkles" | "UserX" | "UserCheck";
}

/**
 * إعدادات وتنسيقات شارات تصنيف العملاء
 */
export const CUSTOMER_CATEGORY_CONFIG: Record<CustomerCategoryKey, CustomerCategoryInfo> = {
  vip: {
    key: "vip",
    get label() {
      return tr("auto.e9d35f38");
    },
    badgeBg: "bg-amber-100 dark:bg-amber-950/80",
    textColor: "text-amber-800 dark:text-amber-300",
    borderColor: "border-amber-300 dark:border-amber-700/60",
    iconName: "Crown",
  },
  new: {
    key: "new",
    get label() {
      return tr("auto.c20df134");
    },
    badgeBg: "bg-emerald-100 dark:bg-emerald-950/80",
    textColor: "text-emerald-800 dark:text-emerald-300",
    borderColor: "border-emerald-300 dark:border-emerald-700/60",
    iconName: "Sparkles",
  },
  inactive: {
    key: "inactive",
    get label() {
      return tr("auto.cbc18737");
    },
    badgeBg: "bg-slate-100 dark:bg-slate-800",
    textColor: "text-slate-600 dark:text-slate-400",
    borderColor: "border-slate-300 dark:border-slate-700",
    iconName: "UserX",
  },
  regular: {
    key: "regular",
    get label() {
      return tr("auto.8e43d7fa");
    },
    badgeBg: "bg-blue-100 dark:bg-blue-950/80",
    textColor: "text-blue-800 dark:text-blue-300",
    borderColor: "border-blue-300 dark:border-blue-700/60",
    iconName: "UserCheck",
  },
};

/**
 * حساب تصنيف العميل بناءً على تاريخ وعدد طلباته
 */
export const calculateCustomerCategory = (orders: Order[]): CustomerCategoryInfo => {
  if (!orders || orders.length === 0) {
    return CUSTOMER_CATEGORY_CONFIG.regular;
  }

  // لماذا: يتم تقييم شرط VIP أولاً لضمان احتفاظ كبار العملاء بشارة التميز بغض النظر عن الفاصل الزمني، يليه فحص الخمول (>60 يوماً) ثم العملاء الجدد (<=30 يوماً).
  const now = new Date();
  const orderCount = orders.length;

  const sortedTimestamps = orders
    .map((o) => new Date(o.createdAt).getTime())
    .filter((t) => !isNaN(t))
    .sort((a, b) => a - b);

  if (sortedTimestamps.length === 0) {
    return CUSTOMER_CATEGORY_CONFIG.regular;
  }

  const firstOrderTime = sortedTimestamps[0];
  const lastOrderTime = sortedTimestamps[sortedTimestamps.length - 1];

  const daysSinceFirstOrder = (now.getTime() - firstOrderTime) / (1000 * 60 * 60 * 24);
  const daysSinceLastOrder = (now.getTime() - lastOrderTime) / (1000 * 60 * 60 * 24);

  // VIP: 5 طلبات فأكثر
  if (orderCount >= 5) {
    return CUSTOMER_CATEGORY_CONFIG.vip;
  }

  // غير نشط: مر أكثر من 60 يوماً على آخر طلب
  if (daysSinceLastOrder > 60) {
    return CUSTOMER_CATEGORY_CONFIG.inactive;
  }

  // عميل جديد: أول طلب خلال آخر 30 يوماً
  if (daysSinceFirstOrder <= 30) {
    return CUSTOMER_CATEGORY_CONFIG.new;
  }

  return CUSTOMER_CATEGORY_CONFIG.regular;
};
