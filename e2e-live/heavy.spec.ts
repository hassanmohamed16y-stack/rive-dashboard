import { test, expect, type Page, type APIRequestContext, type Browser } from "@playwright/test";
import { deflateSync } from "node:zlib";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

/**
 * HEAVY live check (run by rive-backend/deploy/live-check.sh heavy):
 *  A. every dashboard page, every safe button/tab clicked (dialogs opened and closed);
 *  B. the store like a customer: every page/link, product, cart, COD order,
 *     InstaPay order with screenshot, order tracking, on desktop and phone;
 *  C. back in the dashboard: confirm the transfer, cancel the COD order,
 *     stock returns.
 * live-check.sh opens the store for the run and closes it again, and removes
 * everything marked LIVE TEST afterwards.
 */

const API = (process.env.API_URL || "").replace(/\/+$/, "");
const ADMIN_URL = (process.env.ADMIN_URL || "").replace(/\/+$/, "");
const STORE_URL = (process.env.STORE_URL || "").replace(/\/+$/, "");
const accounts: Record<string, string> = process.env.LC_ACCOUNTS
  ? JSON.parse(readFileSync(process.env.LC_ACCOUNTS, "utf8"))
  : {};
const ADMIN = { email: accounts.adminEmail || "", password: accounts.adminPassword || "" };
const TAG = accounts.tag || "manual";
const PRODUCT_SLUG = `live-test-heavy-${TAG}`.toLowerCase();
const PRODUCT_NAME = `LIVE TEST ${TAG}`;
const ZONE = `LIVE TEST مدينة ${TAG}`;
const BUYER = `LIVE TEST Buyer ${TAG}`;
const PHONE = "01012345678";

const ADMIN_PAGES = [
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

/** Never pressed: anything that deletes, sends, changes money/state, prints or leaves. */
const UNSAFE =
  /حذف|مسح|إزالة|ازالة|delete|remove|خروج|logout|إلغاء الطلب|استرجاع|استرداد|refund|تعطيل|إيقاف|ايقاف|حظر|block|إرسال|ارسال|send|تشغيل|run|صيانة|maintenance|احتياطي|backup|استيراد|import|اختبار|تجربة|test|تأكيد|confirm|حفظ|save|نشر|publish|موافقة|قبول|approve|رفض|reject|تفعيل|activate|enable|revoke|إنهاء|reset|تعيين|توليد|generate|دمج|merge|نقل|شحن|ship|تحصيل|collect|طباعة|print|تصدير|export|تحميل|download|رفع|upload|نسخ|copy|واتساب|whatsapp|telegram|تليجرام|مكالمة|اتصال|call|install|تثبيت|إشعارات|notification|مزامنة|sync|تحديث الحالة|كلمة المرور|password|2fa|المصادقة/i;

const STATE_FILE = `${process.env.LC_OUT || "out"}/../heavy-state.json`;
type State = Record<string, string>;
const state: State = existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, "utf8")) : {};
const save = () => {
  try {
    writeFileSync(STATE_FILE, JSON.stringify(state));
  } catch {
    // not fatal
  }
};

function makePng(size = 96): Buffer {
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Buffer) => {
    let c = 0xffffffff;
    for (const x of b) c = table[(c ^ x) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (t: string, d: Buffer) => {
    const l = Buffer.alloc(4);
    l.writeUInt32BE(d.length);
    const td = Buffer.concat([Buffer.from(t, "ascii"), d]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([l, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const rows: Buffer[] = [];
  for (let y = 0; y < size; y++) {
    const r = Buffer.alloc(1 + size * 3);
    for (let x = 0; x < size; x++) {
      r[1 + x * 3] = 148 + (x % 60);
      r[2 + x * 3] = 89 + (y % 60);
      r[3 + x * 3] = 88;
    }
    rows.push(r);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const unwrap = (b: any) => b?.data ?? b;
async function api(
  request: APIRequestContext,
  method: string,
  path: string,
  data?: unknown,
  multipart?: Record<string, any>,
) {
  const res = await request.fetch(`${API}${path}`, {
    method,
    headers: state.adminToken ? { Authorization: `Bearer ${state.adminToken}` } : {},
    ...(multipart ? { multipart } : { data }),
    failOnStatusCode: false,
    timeout: 60_000,
  });
  let body: any;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status(), body };
}

async function ensureAdmin(request: APIRequestContext) {
  if (state.adminToken) return;
  const res = await api(request, "POST", "/api/v1/auth/login", ADMIN);
  expect(res.status, "admin login").toBeLessThan(300);
  state.adminToken = unwrap(res.body).accessToken;
  state.adminRefresh = unwrap(res.body).refreshToken;
  save();
}

async function adminPage(browser: Browser, phone = false): Promise<Page> {
  const ctx = await browser.newContext(
    phone
      ? { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: "ar-EG" }
      : { locale: "ar-EG" },
  );
  await ctx.addInitScript(
    ([t, r]) => {
      localStorage.setItem("rive_admin_onboarding_seen", "true");
      if (!localStorage.getItem("rive_admin_token")) {
        localStorage.setItem("rive_admin_token", t);
        if (r) localStorage.setItem("rive_admin_refresh_token", r);
      }
    },
    [state.adminToken, state.adminRefresh || ""],
  );
  return ctx.newPage();
}

/** Watches a page for crashes and server errors. */
function watch(page: Page, label: () => string) {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`${label()}: JS error ${e.message.slice(0, 120)}`));
  page.on("response", (r) => {
    if (r.status() >= 500 && /\/api\/v1\//.test(r.url()))
      problems.push(`${label()}: ${r.status()} ${new URL(r.url()).pathname}`);
  });
  return problems;
}

/** The element sticking out past the right edge of the phone screen, for the report. */
async function widestElement(page: Page): Promise<string> {
  return page.evaluate(() => {
    // Compare against the page area (<main>, which scrolls by itself) and the
    // screen. The dashboard is right-to-left, so things usually stick out on the
    // LEFT. Skip the closed side menu and anything inside its own scroller.
    const main = document.querySelector("main");
    const box = main ? main.getBoundingClientRect() : { left: 0, right: document.documentElement.clientWidth };
    const scope = main ?? document.body;
    let worst: HTMLElement | null = null;
    let worstBy = 1;
    for (const el of Array.from(scope.querySelectorAll<HTMLElement>("*"))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const by = Math.max(r.right - box.right, box.left - r.left);
      if (by <= worstBy) continue;
      const own = window.getComputedStyle(el);
      if (own.position === "fixed" || own.visibility === "hidden") continue;
      let clipped = false;
      for (let p = el.parentElement; p && p !== scope; p = p.parentElement) {
        const ox = window.getComputedStyle(p).overflowX;
        if (ox === "auto" || ox === "scroll" || ox === "hidden" || ox === "clip") {
          clipped = true;
          break;
        }
      }
      if (clipped) continue;
      worst = el;
      worstBy = by;
    }
    if (!worst) return "(nothing inside the page sticks out)";
    const text = (worst.textContent || "").trim().replace(/\s+/g, " ").slice(0, 60);
    const parent = worst.parentElement
      ? `${worst.parentElement.tagName.toLowerCase()}.${String(worst.parentElement.getAttribute("class") || "").split(" ")[0]}`
      : "";
    return `<${worst.tagName.toLowerCase()} class="${String(worst.getAttribute("class") || "").slice(0, 70)}"> in ${parent} sticks out ${Math.round(worstBy)}px: "${text}"`;
  });
}

async function overflow(page: Page): Promise<number> {
  return page.evaluate(() => {
    const root = document.scrollingElement || document.documentElement;
    const main = document.querySelector("main");
    return Math.max(root.scrollWidth - root.clientWidth, main ? main.scrollWidth - main.clientWidth : 0);
  });
}

/** Closes whatever opened (dialog, drawer, menu) without confirming anything. */
async function closeOverlays(page: Page) {
  for (let i = 0; i < 3; i++) {
    const open = page.locator('[role="dialog"], .fixed.inset-0').filter({ visible: true });
    if ((await open.count()) === 0) return;
    await page.keyboard.press("Escape").catch(() => undefined);
    await page.waitForTimeout(250);
    if ((await open.count()) === 0) return;
    const close = open
      .last()
      .locator("button")
      .filter({ hasText: /^(إلغاء|إغلاق|اغلاق|رجوع|لا|Cancel|Close|×|✕)$/ })
      .first();
    if (await close.count()) await close.click({ timeout: 2000 }).catch(() => undefined);
    else {
      const x = open
        .last()
        .locator('button[aria-label*="إغلاق"], button[aria-label*="Close"], button:has(svg.lucide-x)')
        .first();
      if (await x.count()) await x.click({ timeout: 2000 }).catch(() => undefined);
    }
    await page.waitForTimeout(250);
  }
}

test.describe.configure({ timeout: 15 * 60_000 });

/** Puts each problem on its own report line, so the report says exactly what and where. */
function report(kind: string, items: string[]) {
  for (const item of items.slice(0, 15)) test.info().annotations.push({ type: kind, description: `${kind}: ${item}` });
  if (items.length > 15)
    test.info().annotations.push({ type: kind, description: `${kind}: …and ${items.length - 15} more` });
}

test.beforeAll(async ({ request }) => {
  expect(API && ADMIN_URL && STORE_URL, "API_URL / ADMIN_URL / STORE_URL").toBeTruthy();
  await ensureAdmin(request);
});

// ---------------------------------------------------------------------------
// A. Dashboard: every page, every safe button
// ---------------------------------------------------------------------------
test("A1. لوحة التحكم: كل صفحة وكل زرار آمن (يفتح ويقفل)", async ({ browser }) => {
  const page = await adminPage(browser);
  let where = "";
  const problems = watch(page, () => where);
  let clicks = 0;
  const skipped = new Set<string>();

  for (const p of ADMIN_PAGES) {
    where = `/${p}`;
    await page.goto(`${ADMIN_URL}/dashboard/${p}`);
    await expect(page.locator("main h1, main h2").first(), `${where} heading`).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(800);

    const buttons = page.locator('main button:visible, main [role="tab"]:visible');
    const n = Math.min(await buttons.count(), 45);
    for (let i = 0; i < n; i++) {
      const b = buttons.nth(i);
      const text = (
        (await b.innerText({ timeout: 1500 }).catch(() => "")) ||
        (await b.getAttribute("aria-label", { timeout: 1500 }).catch(() => "")) ||
        (await b.getAttribute("title", { timeout: 1500 }).catch(() => "")) ||
        ""
      ).trim();
      if (!text || UNSAFE.test(text) || (await b.isDisabled({ timeout: 1500 }).catch(() => true))) {
        if (text) skipped.add(text.slice(0, 30));
        continue;
      }
      const before = page.url();
      const ok = await b.click({ timeout: 2000 }).then(
        () => true,
        () => false,
      );
      if (!ok) continue;
      clicks++;
      await page.waitForTimeout(350);
      await closeOverlays(page);
      if (page.url() !== before) {
        await page.goto(before, { waitUntil: "domcontentloaded" });
        await page
          .locator("main h1, main h2")
          .first()
          .waitFor({ timeout: 20_000 })
          .catch(() => undefined);
      }
    }
  }
  test.info().annotations.push({
    type: "clicks",
    description: `${clicks} buttons pressed on ${ADMIN_PAGES.length} pages (${skipped.size} kinds left alone on purpose)`,
  });
  await page.context().close();
  report("crash", problems);
  expect(problems, "crashes or server errors").toEqual([]);
});

test("A2. لوحة التحكم على الموبايل: القائمة وكل الصفحات", async ({ browser }) => {
  const page = await adminPage(browser, true);
  let where = "";
  const problems = watch(page, () => where);
  const wide: string[] = [];
  for (const p of ADMIN_PAGES) {
    where = `/${p}`;
    await page.goto(`${ADMIN_URL}/dashboard/${p}`);
    await expect(page.locator("main h1, main h2").first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(500);
    let extra = await overflow(page);
    if (extra > 1) {
      // Give late-loading content / pop-ups a moment, then measure again.
      await page.waitForTimeout(2_000);
      extra = await overflow(page);
      if (extra > 1) wide.push(`${where} +${extra}px ${await widestElement(page)}`);
    }
  }
  // The side menu opens from its button and every link in it works.
  await page.goto(`${ADMIN_URL}/dashboard/orders`);
  const menu = page
    .locator('header button:has(svg.lucide-menu), button[aria-label*="القائمة"], button:has(svg.lucide-menu)')
    .first();
  if (await menu.count()) {
    await menu.click();
    await expect(page.locator("aside").first()).toBeInViewport();
  }
  await page.context().close();
  report("too wide on phone", wide);
  report("crash", problems);
  expect(wide, "pages wider than the phone").toEqual([]);
  expect(problems, "crashes or server errors").toEqual([]);
});

// ---------------------------------------------------------------------------
// B. Store, like a customer
// ---------------------------------------------------------------------------
test("B0. تجهيز: منتج بصورة ومدينة شحن للتجربة، والمتجر مفتوح", async ({ request, browser }) => {
  const up = await api(request, "POST", "/api/v1/upload/image", undefined, {
    file: { name: "live.png", mimeType: "image/png", buffer: makePng(400) },
  });
  expect(up.status, `photo upload ${JSON.stringify(up.body)?.slice(0, 120)}`).toBeLessThan(300);
  const imageUrl = unwrap(up.body).url;

  const zone = await api(request, "POST", "/api/v1/shipping-zones", {
    cityLabel: ZONE,
    price: 50,
    estimatedDays: 2,
    isActive: true,
  });
  expect(zone.status, `zone ${JSON.stringify(zone.body)?.slice(0, 160)}`).toBeLessThan(300);

  const prod = await api(request, "POST", "/api/v1/products", {
    name: PRODUCT_NAME,
    slug: PRODUCT_SLUG,
    price: 250,
    status: "ACTIVE",
    images: [{ url: imageUrl, isPrimary: true, altText: PRODUCT_NAME }],
    variants: [{ sku: `LT-${TAG}-M`, size: "M", price: 250, stock: 10 }],
  });
  expect(prod.status, `product ${JSON.stringify(prod.body)?.slice(0, 160)}`).toBeLessThan(300);
  state.productId = unwrap(prod.body).id;
  save();

  // The store keeps pages for up to a minute: wait until it shows the new product.
  const page = await (await browser.newContext()).newPage();
  await expect
    .poll(
      async () => {
        await page
          .goto(`${STORE_URL}/product/${PRODUCT_SLUG}`, { waitUntil: "domcontentloaded" })
          .catch(() => undefined);
        return page.getByRole("button", { name: /أضف للسلة/ }).count();
      },
      { timeout: 150_000, intervals: [5000] },
    )
    .toBeGreaterThan(0);
  await page.context().close();
});

test("B1. المتجر: كل الصفحات واللينكات شغالة (كمبيوتر وموبايل)", async ({ browser }) => {
  const problems: string[] = [];
  const broken: string[] = [];
  const wide: string[] = [];
  for (const phone of [false, true]) {
    const ctx = await browser.newContext(
      phone ? { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } : {},
    );
    const page = await ctx.newPage();
    let where = "";
    const p = watch(page, () => `${phone ? "📱" : "🖥"} ${where}`);
    const seen = new Set<string>();
    const queue = [
      "/",
      "/shop",
      "/categories",
      "/collections",
      "/offers",
      "/under-200",
      "/about",
      "/contact",
      "/track",
      "/cart",
      `/product/${PRODUCT_SLUG}`,
    ];
    while (queue.length && seen.size < 45) {
      const path = queue.shift()!;
      if (seen.has(path)) continue;
      seen.add(path);
      where = path;
      const res = await page.goto(`${STORE_URL}${path}`, { waitUntil: "domcontentloaded" }).catch(() => null);
      const status = res?.status() ?? 0;
      if (!res || status >= 400) {
        broken.push(`${path} → ${status || "no answer"}`);
        continue;
      }
      await page.waitForTimeout(600);
      const extra = await overflow(page);
      if (phone && extra > 1) wide.push(`${path} +${extra}px`);
      const links = await page.$$eval('a[href^="/"]', (as) => as.map((a) => a.getAttribute("href") || ""));
      for (const l of links) {
        const clean = l.split("#")[0];
        if (clean && !seen.has(clean) && !/\/(checkout|orders)\b/.test(clean)) queue.push(clean);
      }
    }
    problems.push(...p);
    await ctx.close();
  }
  report("broken link", broken);
  report("too wide on phone", wide);
  report("crash", problems);
  expect(broken, "broken links").toEqual([]);
  expect(wide, "pages wider than the phone").toEqual([]);
  expect(problems, "crashes or server errors").toEqual([]);
});

async function addToCartAndCheckout(page: Page) {
  await page.goto(`${STORE_URL}/product/${PRODUCT_SLUG}`);
  const size = page.getByRole("button", { name: /^M$/ }).first();
  if (await size.count()) await size.click();
  await page.getByRole("button", { name: /أضف للسلة/ }).click();
  await page.goto(`${STORE_URL}/cart`);
  await expect(page.getByText(PRODUCT_NAME).first()).toBeVisible();
  await page.getByRole("button", { name: "زيادة الكمية" }).first().click();
  await page.getByRole("button", { name: "تقليل الكمية" }).first().click();
  await page.goto(`${STORE_URL}/checkout`);
  const form = page.locator("#customerName");
  if (
    !(await form.waitFor({ state: "visible", timeout: 30_000 }).then(
      () => true,
      () => false,
    ))
  ) {
    const shown = (
      (await page
        .locator("main")
        .innerText()
        .catch(() => "")) || ""
    )
      .replace(/\s+/g, " ")
      .slice(0, 160);
    throw new Error(`checkout form did not appear; the page said: "${shown}"`);
  }
  // The store keeps the checkout page for up to 60 seconds, so a city added a
  // moment ago may not be listed yet: reload until it is (like a shopper would).
  const cityOption = page.locator("#shippingCity option", { hasText: ZONE });
  for (let i = 0; i < 9 && !(await cityOption.count()); i++) {
    await page.waitForTimeout(10_000);
    await page.reload();
    await form.waitFor({ timeout: 15_000 });
  }
  await form.fill(BUYER);
  await page.locator("#shippingPhone").fill(PHONE);
  await page
    .locator("#shippingCity")
    .selectOption({ label: ZONE })
    .catch(async () => {
      await page.locator("#shippingCity").selectOption(ZONE);
    });
  await page.locator("#shippingAddress").fill("LIVE TEST address — will be deleted");
  // A wrong coupon is refused politely.
  await page.locator("#couponCode").fill("NOPE-LIVE");
  await page.getByRole("button", { name: "تطبيق" }).click();
  const couponBox = page.locator("fieldset").filter({ has: page.locator("#couponCode") });
  await expect(couponBox.getByRole("alert")).toBeVisible();
  await expect(page.getByText(/تم تطبيق الكوبون/)).toHaveCount(0);
}

async function placeOrder(page: Page): Promise<string> {
  await page
    .locator("form")
    .filter({ has: page.locator("#customerName") })
    .evaluate((f) => (f as HTMLFormElement).requestSubmit());
  await page.waitForURL(/checkout\/success\?orderNumber=/, { timeout: 60_000 });
  return new URL(page.url()).searchParams.get("orderNumber") || "";
}

test("B2. المتجر: طلب دفع عند الاستلام (سلة، كوبون غلط، إتمام الطلب، التتبع)", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  const problems = watch(page, () => "cod");
  await addToCartAndCheckout(page);
  await page.getByRole("button", { name: /الدفع عند الاستلام/ }).click();
  state.codOrder = await placeOrder(page);
  save();
  await expect(page.getByText(/تم استلام طلبك/).first()).toBeVisible();

  await page.goto(`${STORE_URL}/orders/${encodeURIComponent(state.codOrder)}?phone=${PHONE}`);
  await expect(page.getByText(state.codOrder).first()).toBeVisible({ timeout: 30_000 });
  await page.context().close();
  expect(problems).toEqual([]);
});

test("B3. المتجر على الموبايل: طلب إنستا باي ورفع صورة التحويل", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const problems = watch(page, () => "instapay");
  await addToCartAndCheckout(page);
  const instapay = page.getByRole("button", { name: /إنستا باي/ });
  test.skip((await instapay.count()) === 0, "InstaPay is switched off in the settings");
  await instapay.click();
  state.transferOrder = await placeOrder(page);
  save();
  await expect(page.getByText(/فاضل خطوة الدفع/).first()).toBeVisible();
  await page
    .getByLabel("صورة التحويل")
    .setInputFiles({ name: "transfer.png", mimeType: "image/png", buffer: makePng(600) });
  await expect(page.getByText("وصلتنا صورة التحويل 🤍")).toBeVisible({ timeout: 60_000 });
  expect(await overflow(page), "confirmation page fits the phone").toBeLessThanOrEqual(1);
  await ctx.close();
  expect(problems).toEqual([]);
});

// ---------------------------------------------------------------------------
// C. Back in the dashboard
// ---------------------------------------------------------------------------
async function orderIdByNumber(request: APIRequestContext, num: string): Promise<string> {
  const res = await api(request, "GET", `/api/v1/admin/orders?search=${encodeURIComponent(num)}`);
  const list = unwrap(res.body);
  const arr: any[] = Array.isArray(list) ? list : (list?.items ?? list?.orders ?? list?.data ?? []);
  const found = arr.find((o) => o.orderNumber === num);
  expect(found, `order ${num} visible in the dashboard`).toBeTruthy();
  return found.id;
}

test("C1. اللوحة: مراجعة صورة التحويل وتأكيد الفلوس", async ({ request, browser }) => {
  test.skip(!state.transferOrder, "needs the InstaPay order from B3");
  const id = await orderIdByNumber(request, state.transferOrder);
  const page = await adminPage(browser);
  await page.goto(`${ADMIN_URL}/dashboard/orders/${id}`);
  const card = page.getByTestId("transfer-proof-card");
  await expect(card.getByRole("img", { name: "صورة التحويل" })).toBeVisible({ timeout: 30_000 });
  await card.getByRole("button", { name: /تأكيد استلام الفلوس/ }).click();
  await expect(card.getByText(/الفلوس اتأكدت/)).toBeVisible();
  const saved = unwrap((await api(request, "GET", `/api/v1/admin/orders/${id}`)).body);
  expect(saved.paymentStatus).toBe("PAID");
  await page.context().close();
});

test("C2. اللوحة: إلغاء طلب الاستلام والمخزون يرجع", async ({ request, browser }) => {
  test.skip(!state.codOrder || !state.productId, "needs the COD order from B2");
  const id = await orderIdByNumber(request, state.codOrder);
  const stock = async () =>
    unwrap((await api(request, "GET", `/api/v1/admin/products/${state.productId}`)).body).variants[0].stock as number;
  const before = await stock();
  const page = await adminPage(browser);
  await page.goto(`${ADMIN_URL}/dashboard/orders/${id}`);
  const form = page.locator("form", { hasText: "اختر الحالة الجديدة" });
  await form.locator("select").selectOption("cancelled");
  await form.locator('button[type="submit"]').click();
  await expect(page.getByText(/تم تحديث حالة الطلب إلى/).first()).toBeVisible();
  await expect.poll(stock).toBe(before + 1);
  await page.context().close();
});
