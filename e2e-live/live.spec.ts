import { test, expect, type Page, type APIRequestContext, type BrowserContext } from "@playwright/test";
import { deflateSync } from "node:zlib";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

/**
 * Live check of the REAL dashboard, driven like a person would: log in, open every
 * page, add a product with a photo, move an order through its statuses, check the
 * phone layout, offline notice, that a store customer is kept out, and logout.
 *
 * Accounts and data are created and removed by rive-backend/deploy/live-check.sh.
 * Everything this test creates is named with LC_TAG so the cleanup finds it.
 */

const API = (process.env.API_URL || "").replace(/\/+$/, "");
// Temporary accounts written by live-check.sh (deleted again when the check ends).
const accounts: Record<string, string> = process.env.LC_ACCOUNTS
  ? JSON.parse(readFileSync(process.env.LC_ACCOUNTS, "utf8"))
  : {};
const ADMIN = { email: accounts.adminEmail || "", password: accounts.adminPassword || "" };
const CUSTOMER = { email: accounts.customerEmail || "", password: accounts.customerPassword || "" };
const TAG = accounts.tag || "manual";
const PRODUCT_NAME = `LIVE TEST ${TAG}`;
const PRODUCT_SLUG = `live-test-${TAG}`.toLowerCase();

const PAGES = [
  "stats",
  "orders",
  "orders/new",
  "products",
  "stock",
  "categories",
  "collections",
  "bundles",
  "customers",
  "coupons",
  "shipping-zones",
  "reviews",
  "returns",
  "payments",
  "abandoned-carts",
  "conversations",
  "inbox",
  "banners",
  "static-pages",
  "message-templates",
  "system-lists",
  "suppliers",
  "expenses",
  "users",
  "automation",
  "audit-log",
  "security",
  "app",
  "settings",
];

// One worker, in order. If a check fails Playwright restarts the worker, so every
// check after the first logs in again on its own (ensureAdmin) instead of being skipped.

let ctx: BrowserContext;
let page: Page;
let adminToken = "";
let adminRefresh = "";
let productId = "";
let variantId = "";
let orderId = "";
let orderNumber = "";

// If a check fails, Playwright restarts the worker and these variables are lost.
// Keep them in a small file so the next checks continue (and the login limit of
// 5 tries per 15 minutes is not used up by logging in again and again).
const STATE_FILE = `${process.env.LC_OUT || "out"}/../state.json`;
function saveState() {
  try {
    writeFileSync(STATE_FILE, JSON.stringify({ adminToken, adminRefresh, productId, variantId, orderId, orderNumber }));
  } catch {
    // not fatal
  }
}
function loadState() {
  if (!existsSync(STATE_FILE)) return;
  try {
    const st = JSON.parse(readFileSync(STATE_FILE, "utf8"));
    ({ adminToken, adminRefresh, productId, variantId, orderId, orderNumber } = {
      adminToken,
      adminRefresh,
      productId,
      variantId,
      orderId,
      orderNumber,
      ...st,
    });
  } catch {
    // ignore
  }
}

/** A real 96×96 PNG made here, so no image file has to exist on the server. */
function makePng(size = 96): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const rows: Buffer[] = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3);
    for (let x = 0; x < size; x++) {
      row[1 + x * 3] = 148 + (x % 40);
      row[2 + x * 3] = 89 + (y % 40);
      row[3 + x * 3] = 88;
    }
    rows.push(row);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const unwrap = (body: any) => body?.data ?? body;
const listOf = (body: any): any[] => {
  const b = unwrap(body);
  if (Array.isArray(b)) return b;
  return b?.items ?? b?.products ?? b?.orders ?? b?.data ?? [];
};

async function api(request: APIRequestContext, method: string, path: string, token?: string, data?: unknown) {
  const res = await request.fetch(`${API}${path}`, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    data,
    failOnStatusCode: false,
  });
  let body: any;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status(), body };
}

async function phoneOverflow(p: Page): Promise<number> {
  return p.evaluate(() => {
    const root = document.scrollingElement || document.documentElement;
    const main = document.querySelector("main");
    return Math.max(root.scrollWidth - root.clientWidth, main ? main.scrollWidth - main.clientWidth : 0);
  });
}

/** Signs the dashboard in with the temporary admin if this worker is not signed in yet. */
async function ensureAdmin(request: APIRequestContext) {
  if (!adminToken) loadState();
  if (!adminToken) {
    const res = await api(request, "POST", "/api/v1/auth/login", undefined, ADMIN);
    expect(res.status, "admin login (API)").toBeLessThan(300);
    adminToken = unwrap(res.body).accessToken;
    adminRefresh = unwrap(res.body).refreshToken;
    saveState();
  }
  // A plain file on the same site: lets us write the token without the app redirecting mid-way.
  await page.goto("/robots.txt");
  await page.evaluate(
    ([t, r]) => {
      localStorage.setItem("rive_admin_token", t);
      if (r) localStorage.setItem("rive_admin_refresh_token", r);
    },
    [adminToken, adminRefresh],
  );
}

test.beforeAll(async ({ browser }) => {
  expect(API, "API_URL").toBeTruthy();
  expect(ADMIN.email, "temporary admin account").toBeTruthy();
  ctx = await browser.newContext();
  // A brand-new admin gets the welcome tour on first login; it covers the screen and
  // would block every click. A real person closes it once, so mark it as seen.
  await ctx.addInitScript(() => localStorage.setItem("rive_admin_onboarding_seen", "true"));
  page = await ctx.newPage();
});

// When a check fails, say where the browser was and what was on top of the screen.
// eslint-disable-next-line no-empty-pattern -- Playwright needs the fixtures argument first
test.afterEach(async ({}, info) => {
  if (info.status === info.expectedStatus || !page || page.isClosed()) return;
  const onTop = await page
    .locator('[role="dialog"], .fixed.inset-0')
    .evaluateAll((els) =>
      els
        .filter((e) => (e as HTMLElement).offsetParent !== null || window.getComputedStyle(e).position === "fixed")
        .map((e) => (e.textContent || "").trim().slice(0, 80)),
    )
    .catch(() => [] as string[]);
  info.annotations.push({
    type: "where",
    description: `page: ${page.url()}${onTop.length ? ` | on top: ${onTop.join(" / ")}` : ""}`,
  });
});

test.afterAll(async () => {
  await ctx?.close();
});

test("1. دخول المدير من شاشة تسجيل الدخول", async () => {
  await page.goto("/login");
  await page.getByPlaceholder("اسم المستخدم").fill(ADMIN.email);
  await page.getByPlaceholder("••••••••").fill(ADMIN.password);
  await page.getByRole("button", { name: /تسجيل الدخول|Log In/i }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 });
  adminToken = (await page.evaluate(() => localStorage.getItem("rive_admin_token"))) || "";
  adminRefresh = (await page.evaluate(() => localStorage.getItem("rive_admin_refresh_token"))) || "";
  saveState();
  expect(adminToken, "token saved after login").toBeTruthy();
});

test("2. كل صفحات اللوحة بتفتح من غير أخطاء", async ({ request }) => {
  await ensureAdmin(request);
  const problems: string[] = [];
  const onError = (e: Error) => problems.push(`JS error: ${e.message.slice(0, 120)}`);
  const onResponse = (r: import("@playwright/test").Response) => {
    if (r.url().startsWith(API) && r.status() >= 500) problems.push(`${r.status()} ${new URL(r.url()).pathname}`);
  };
  page.on("pageerror", onError);
  page.on("response", onResponse);
  for (const p of PAGES) {
    const before = problems.length;
    await page.goto(`/dashboard/${p}`);
    await expect(page.locator("main h1, main h2").first(), `/dashboard/${p} heading`).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(1200);
    if (problems.length > before)
      problems.splice(before, problems.length - before, ...problems.slice(before).map((x) => `/${p}: ${x}`));
  }
  page.off("pageerror", onError);
  page.off("response", onResponse);
  expect(problems, "server errors or page crashes").toEqual([]);
});

test("3. إضافة منتج بصورة من الشاشة", async ({ request }) => {
  await ensureAdmin(request);
  await page.goto("/dashboard/products");
  await expect(page.locator("main h1").first()).toBeVisible();
  await page.locator("main button:has(svg.lucide-plus)").first().click();
  const dialog = page.locator('[role="dialog"], .fixed.inset-0').last();
  await expect(dialog.getByLabel(/^اسم المنتج/)).toBeVisible();

  await dialog.getByLabel(/^اسم المنتج/).fill(PRODUCT_NAME);
  await dialog.getByLabel(/^المعرّف الرابط/).fill(PRODUCT_SLUG);
  await dialog.getByPlaceholder("0.00").first().fill("250");
  await dialog.getByPlaceholder("0", { exact: true }).first().fill("5");

  const upload = page.waitForResponse((r) => /\/upload/.test(r.url()) && r.request().method() === "POST", {
    timeout: 60_000,
  });
  await dialog
    .locator('input[type="file"]')
    .first()
    .setInputFiles({ name: "live-test.png", mimeType: "image/png", buffer: makePng() });
  const up = await upload;
  expect(up.status(), "photo upload").toBeLessThan(300);
  await page.waitForTimeout(800);

  const save = page.waitForResponse(
    (r) =>
      /\/products(\?|$)/.test(new URL(r.url()).pathname + new URL(r.url()).search) && r.request().method() === "POST",
    { timeout: 60_000 },
  );
  await dialog.getByRole("button", { name: /إضافة المنتج/ }).click();
  const saved = await save;
  const why = saved.status() >= 300 ? ` — server said: ${(await saved.text().catch(() => "")).slice(0, 200)}` : "";
  expect(saved.status(), `save product${why}`).toBeLessThan(300);
  await expect(page.getByText(PRODUCT_NAME).first()).toBeVisible({ timeout: 30_000 });

  // Check on the server: one size with 5 in stock and the photo attached.
  const list = await api(request, "GET", "/api/v1/admin/products?limit=100", adminToken);
  const found = listOf(list.body).find((p: any) => p.slug === PRODUCT_SLUG);
  expect(found, "product stored on the server").toBeTruthy();
  productId = found.id;
  const detail = unwrap((await api(request, "GET", `/api/v1/admin/products/${productId}`, adminToken)).body);
  expect(detail.images?.length ?? 0, "photo stored").toBeGreaterThan(0);
  expect(detail.variants?.length ?? 0, "size stored").toBeGreaterThan(0);
  variantId = detail.variants[0].id;
  saveState();
  expect(detail.variants[0].stock).toBe(5);
});

test("4. طلب جديد يظهر في اللوحة والمخزون ينقص", async ({ request }) => {
  await ensureAdmin(request);
  test.skip(!variantId, "needs the product from step 3");
  const res = await api(request, "POST", "/api/v1/admin/orders/manual", adminToken, {
    channel: "WHATSAPP",
    customerName: `LIVE TEST ${TAG}`,
    shippingPhone: "01012345678",
    shippingAddress: "Live check — will be deleted",
    shippingCity: "القاهرة",
    shippingFee: 50,
    notes: `LIVE TEST ${TAG}`,
    items: [{ productVariantId: variantId, quantity: 1 }],
  });
  expect(res.status, JSON.stringify(res.body)?.slice(0, 200)).toBeLessThan(300);
  const order = unwrap(res.body);
  orderId = order.id;
  orderNumber = order.orderNumber;
  saveState();

  await page.goto("/dashboard/orders");
  await expect(page.getByText(orderNumber).first()).toBeVisible({ timeout: 30_000 });

  const detail = unwrap((await api(request, "GET", `/api/v1/admin/products/${productId}`, adminToken)).body);
  expect(detail.variants[0].stock, "stock after one sale").toBe(4);
});

test("5. تغيير حالة الطلب خطوة خطوة والشاشة تتحدث فوراً", async ({ request }) => {
  await ensureAdmin(request);
  test.skip(!orderId, "needs the order from step 4");
  await page.goto(`/dashboard/orders/${orderId}`);
  await expect(page.getByText(orderNumber).first()).toBeVisible();
  const form = page.locator("form", { hasText: "اختر الحالة الجديدة" });
  const options = () =>
    form.locator("select option").evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value));

  // Orders typed in by staff start as "confirmed"; walk forward from wherever it starts.
  const flow = ["pending", "confirmed", "processing", "shipped", "delivered"];
  const current = String(
    unwrap((await api(request, "GET", `/api/v1/admin/orders/${orderId}`, adminToken)).body).status,
  ).toLowerCase();
  const start = flow.indexOf(current);
  expect(start, `unexpected starting status ${current}`).toBeGreaterThanOrEqual(0);
  const steps = flow.slice(start + 1, flow.indexOf("shipped") + 1);
  expect(steps.length, "at least one status change to try").toBeGreaterThan(0);

  for (const next of steps) {
    await expect.poll(options).toContain(next);
    await form.locator("select").selectOption(next);
    const patched = page.waitForResponse((r) => /\/status$/.test(r.url()) && r.request().method() === "PATCH");
    await form.locator('button[type="submit"]').click();
    expect((await patched).status(), `change to ${next}`).toBeLessThan(300);
    await expect(page.getByText(/تم تحديث حالة الطلب إلى/).first()).toBeVisible();
    // The next step is offered right away, without reloading the page.
    const after = flow[flow.indexOf(next) + 1];
    await expect.poll(options).toContain(after);
  }

  const saved = unwrap((await api(request, "GET", `/api/v1/admin/orders/${orderId}`, adminToken)).body);
  expect(saved.status).toBe("SHIPPED");
});

test("6. شاشة الموبايل: مفيش صفحة بتتحرك بالعرض", async ({ request }) => {
  await ensureAdmin(request);
  const phone = await ctx.browser()!.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    locale: "ar-EG",
  });
  const p = await phone.newPage();
  await p.goto(`${process.env.ADMIN_URL}/robots.txt`);
  await p.evaluate((t) => localStorage.setItem("rive_admin_token", t), adminToken);
  const wide: string[] = [];
  const paths = ["stats", "orders", "products", "customers", "stock", "settings", "app"];
  if (orderId) paths.push(`orders/${orderId}`);
  for (const path of paths) {
    await p.goto(`${process.env.ADMIN_URL}/dashboard/${path}`);
    await expect(p.locator("main h1, main h2").first()).toBeVisible({ timeout: 30_000 });
    await p.waitForTimeout(1000);
    const extra = await phoneOverflow(p);
    if (extra > 1) wide.push(`/${path} (+${extra}px)`);
  }
  await phone.close();
  expect(wide, "pages wider than the phone").toEqual([]);
});

test("7. رسالة «مفيش إنترنت» بتظهر لما النت يفصل", async ({ request }) => {
  await ensureAdmin(request);
  await page.goto("/dashboard/orders");
  await expect(page.locator("main h1").first()).toBeVisible();
  await ctx.setOffline(true);
  await expect(page.getByText(/مفيش إنترنت/)).toBeVisible();
  await ctx.setOffline(false);
  await expect(page.getByText(/مفيش إنترنت/)).toHaveCount(0);
});

test("8. زبون المتجر ممنوع من اللوحة", async ({ request, browser }) => {
  const login = await api(request, "POST", "/api/v1/auth/login", undefined, CUSTOMER);
  expect(login.status, "customer login").toBeLessThan(300);
  const customerToken = unwrap(login.body).accessToken;

  expect((await api(request, "GET", "/api/v1/admin/orders", customerToken)).status, "customer token on admin API").toBe(
    403,
  );
  expect((await api(request, "GET", "/api/v1/admin/orders")).status, "no token on admin API").toBe(401);

  const c = await browser.newContext();
  const p = await c.newPage();
  await p.goto(`${process.env.ADMIN_URL}/robots.txt`);
  await p.evaluate((t) => localStorage.setItem("rive_admin_token", t), customerToken);
  await p.goto(`${process.env.ADMIN_URL}/dashboard/orders`);
  await expect(p).toHaveURL(/\/login/);
  expect(await p.evaluate(() => localStorage.getItem("rive_admin_token")), "customer token wiped").toBeNull();
  await c.close();
});

test("9. باسورد غلط مرفوض", async ({ request }) => {
  const res = await api(request, "POST", "/api/v1/auth/login", undefined, {
    email: CUSTOMER.email,
    password: "wrong-password-123",
  });
  expect(res.status).toBe(401);
});

test("10. تسجيل الخروج بيقفل الجلسة فوراً", async ({ request }) => {
  await ensureAdmin(request);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard/orders");
  await expect(page.locator("main h1").first()).toBeVisible();
  await page
    .getByRole("button", { name: /تسجيل خروج/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/login/);
  expect(await page.evaluate(() => localStorage.getItem("rive_admin_token")), "token wiped").toBeNull();
  // An admin-only address (the profile address has its own tight per-minute limit).
  expect((await api(request, "GET", "/api/v1/admin/orders", adminToken)).status, "old token after logout").toBe(401);
  await page.goto("/dashboard/orders");
  await expect(page).toHaveURL(/\/login/);
});
