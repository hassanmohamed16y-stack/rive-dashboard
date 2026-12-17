/** Realistic sample payloads shaped like the backend responses (used by the e2e mock API). */
const now = "2026-10-20T10:00:00.000Z";

export const order = (over: Record<string, unknown> = {}) => ({
  id: "ord-1",
  orderNumber: "RIVE-1001",
  status: "PENDING",
  paymentStatus: "PENDING",
  paymentMethod: "COD",
  subtotal: 900,
  discount: 0,
  shippingFee: 50,
  codFee: 0,
  totalAmount: 950,
  customerName: "منى أحمد",
  customerEmail: "mona@example.com",
  shippingPhone: "01012345678",
  shippingAddress: "شارع التحرير 5",
  shippingCity: "القاهرة",
  shippingCountry: "مصر",
  createdAt: now,
  updatedAt: now,
  items: [
    {
      id: "it-1",
      quantity: 2,
      unitPrice: 450,
      totalPrice: 900,
      productVariant: { sku: "SKU-1", product: { name: "قميص نوم حرير" } },
    },
  ],
  ...over,
});

export const orders = [
  order(),
  order({
    id: "ord-2",
    orderNumber: "RIVE-1002",
    status: "CONFIRMED",
    customerName: "سارة علي",
    customerEmail: "sara@example.com",
  }),
  order({
    id: "ord-3",
    orderNumber: "RIVE-1003",
    status: "SHIPPED",
    paymentStatus: "PAID",
    customerName: "هدى محمود",
    customerEmail: "hoda@example.com",
  }),
];

export const listOf = <T>(items: T[]) => ({
  items,
  data: items,
  total: items.length,
  page: 1,
  limit: 10,
  totalPages: 1,
});

export const category = (over = {}) => ({
  id: "cat-1",
  name: "قمصان نوم",
  slug: "nightgowns",
  description: "قمصان نوم حرير",
  isFeatured: false,
  isActive: true,
  productsCount: 2,
  createdAt: now,
  ...over,
});
export const product = (over = {}) => ({
  id: "prod-1",
  name: "قميص نوم حرير",
  slug: "silk-nightgown",
  description: "حرير ناعم",
  shortDescription: "ناعم",
  price: 450,
  compareAtPrice: 550,
  status: "ACTIVE",
  isFeatured: false,
  displayOrder: 1,
  category: category(),
  categorySlug: "nightgowns",
  images: [{ id: "img-1", url: "https://example.com/a.jpg", altText: "صورة", isPrimary: true, sortOrder: 0 }],
  variants: [{ id: "var-1", sku: "SKU-1", size: "M", price: 450, stock: 12, isAvailable: true }],
  createdAt: now,
  updatedAt: now,
  ...over,
});
export const coupon = (over = {}) => ({
  id: "cp-1",
  code: "WELCOME10",
  type: "PERCENTAGE",
  value: 10,
  isActive: true,
  usageLimit: 100,
  usageCount: 3,
  usagePerCustomer: 1,
  minOrderAmount: 200,
  expiresAt: "2027-01-01T00:00:00.000Z",
  createdAt: now,
  ...over,
});
export const zone = (over = {}) => ({
  id: "z-1",
  cityLabel: "القاهرة",
  price: 50,
  estimatedDays: 2,
  isActive: true,
  sortOrder: 1,
  createdAt: now,
  ...over,
});
export const collection = (over = {}) => ({
  id: "col-1",
  name: "مجموعة الصيف",
  slug: "summer",
  description: "صيف",
  imageUrl: "https://example.com/c.jpg",
  isFeatured: true,
  productsCount: 1,
  createdAt: now,
  ...over,
});
export const supplier = (over = {}) => ({
  id: "sup-1",
  name: "مصنع النور",
  contactName: "أحمد",
  email: "nour@example.com",
  phone: "01011112222",
  address: "القاهرة",
  notes: "",
  createdAt: now,
  ...over,
});
export const banner = (over = {}) => ({
  id: "ban-1",
  titleAr: "خصم الخريف",
  subtitleAr: "خصم 20%",
  imageUrl: "https://example.com/b.jpg",
  linkUrl: "/sale",
  startsAt: now,
  endsAt: "2027-01-01T00:00:00.000Z",
  sortOrder: 1,
  isActive: true,
  createdAt: now,
  ...over,
});
export const expense = (over = {}) => ({
  id: "exp-1",
  title: "إيجار",
  category: "مصاريف ثابتة",
  amount: 5000,
  date: now,
  notes: "",
  createdAt: now,
  ...over,
});
export const customer = (over = {}) => ({
  id: "cus-1",
  name: "منى أحمد",
  email: "mona@example.com",
  phone: "01012345678",
  tier: "REGULAR",
  isBlocked: false,
  ordersCount: 2,
  totalSpent: 1900,
  createdAt: now,
  ...over,
});
export const role = (over = {}) => ({
  id: "role-1",
  name: "sales_manager",
  label: "مدير المبيعات",
  permissions: [],
  _count: { users: 1 },
  createdAt: now,
  ...over,
});
export const user = (over = {}) => ({
  id: "usr-2",
  name: "علا",
  email: "ola@example.com",
  username: "ola",
  role: "ADMIN",
  roleName: "sales_manager",
  isActive: true,
  createdAt: now,
  ...over,
});

export const staticPage = (over = {}) => ({
  id: "sp-1",
  slug: "privacy",
  titleAr: "سياسة الخصوصية",
  titleEn: "Privacy",
  contentAr: "نص السياسة",
  contentEn: "Policy",
  seoTitle: "خصوصية",
  seoDescription: "وصف",
  isPublished: true,
  updatedAt: now,
  ...over,
});
export const template = (over = {}) => ({
  id: "mt-1",
  type: "order_confirmed",
  channel: "EMAIL",
  subject: "تم تأكيد طلبك",
  bodyAr: "شكراً لطلبك",
  bodyEn: "Thanks",
  isActive: true,
  updatedAt: now,
  ...over,
});
export const workflow = (over = {}) => ({
  id: "wf-1",
  key: "abandoned_cart",
  name: "استرجاع السلة المتروكة",
  description: "يرسل تذكير",
  isActive: true,
  trustLevel: "SUGGEST",
  lastRunAt: now,
  ...over,
});
export const permission = (key: string, label: string, dept = "المنتجات") => ({
  id: `perm-${key}`,
  key,
  label,
  department: dept,
});
