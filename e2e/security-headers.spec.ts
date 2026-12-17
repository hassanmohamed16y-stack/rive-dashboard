import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { test, expect } from "./fixtures";
import { listOf, order, product } from "./data";

/**
 * Phase 4D (SEC-A1): the production build under its Content-Security-Policy and the vercel.json
 * headers. Runs only against a production build served like Vercel serves it:
 *
 *   VITE_API_URL=https://api.rive-e2e.invalid npm run build
 *   node scripts/serve-dist.mjs --port 4173 &
 *   E2E_PROD_BUILD=1 E2E_API_ORIGIN=https://api.rive-e2e.invalid PLAYWRIGHT_TEST_BASE_URL=http://127.0.0.1:4173 npx playwright test e2e/security-headers.spec.ts
 *
 * The dev server (the default e2e target) has no CSP, so the suite is skipped there.
 */
test.skip(!process.env.E2E_PROD_BUILD, "needs the production build (see the comment at the top)");

const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as {
  headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
};
const expected = vercel.headers.find((h) => h.source === "/(.*)")!.headers;
const API = process.env.E2E_API_ORIGIN ?? "";
const IMG = "https://res.cloudinary.com/rive-e2e/image/upload/v1/sample.jpg";

/** Collects every CSP violation of the page (in all frames) from the start. */
async function watchViolations(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    (window as unknown as { __csp: string[] }).__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => {
      (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  return () => page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);
}

test.describe("security headers", () => {
  for (const path of ["/", "/login", "/dashboard/orders/ord-1", "/sw.js", "/manifest.webmanifest", "/print.css"]) {
    test(`every header from vercel.json on ${path}`, async ({ request }) => {
      const res = await request.get(path);
      expect(res.status()).toBe(200);
      const headers = res.headers();
      for (const h of expected) expect(headers[h.key.toLowerCase()], h.key).toBe(h.value);
    });
  }

  test("the document policy is the first element of <head> on deep links too, and allows exactly the API origin", async ({
    request,
  }) => {
    const html = await (await request.get("/dashboard/refunds")).text();
    const head = html.slice(html.indexOf("<head>") + 6).trimStart();
    expect(head.startsWith('<meta http-equiv="Content-Security-Policy"')).toBe(true);
    const policy = head.slice(0, head.indexOf(">")).replace(/&#39;/g, "'");
    expect(policy).toContain("script-src 'self';");
    expect(policy).not.toMatch(/unsafe-inline|unsafe-eval/);
    expect(policy).toContain(`connect-src 'self'${API ? ` ${API}` : ""};`);
  });
});

test.describe("the app works under the policy (no violations)", () => {
  test("login, then the main pages: dashboard, orders, order with refund / return, refunds, returns, payments, products", async ({
    page,
    api,
  }) => {
    const violations = await watchViolations(page);
    // logged out first: the login form
    await page.addInitScript(() => {
      if (!sessionStorage.getItem("e2e-logged-in")) {
        localStorage.removeItem("rive_admin_signed_in");
      }
    });
    api.on("POST", "/auth/login", { authMode: "cookie", csrfToken: "test-csrf" });
    const shipped = order({
      id: "ord-1",
      status: "DELIVERED",
      paymentStatus: "PAID",
      paymentMethod: "ONLINE",
      paymobTransactionId: "tx-1",
      refunds: [],
      returns: [
        {
          id: "ret-1",
          orderId: "ord-1",
          type: "RETURN",
          status: "INSPECTED",
          reason: "Size",
          note: null,
          source: "admin",
          createdAt: "2026-11-10T10:00:00Z",
          receivedAt: "2026-11-10T11:00:00Z",
          inspectedAt: "2026-11-10T12:00:00Z",
          inspectionResult: "PASSED",
          inspectionNote: "Tags on",
          decidedAt: null,
        },
      ],
      refundEligibility: { allowed: false, code: "REFUND_REQUIRES_APPROVED_RETURN", returnId: null },
    });
    api.on("GET", "/admin/orders/ord-1", shipped);
    api.on("GET", "/admin/orders", listOf([shipped]));
    api.on(
      "GET",
      "/admin/products",
      listOf([product({ images: [{ id: "img-1", url: IMG, altText: "صورة", isPrimary: true, sortOrder: 0 }] })]),
    );

    await page.goto("/login");
    await page.getByPlaceholder("••••••••").fill("password123");
    await page.locator("input").first().fill("admin@example.com");
    await page.evaluate(() => sessionStorage.setItem("e2e-logged-in", "1"));
    await page.getByRole("button", { name: /تسجيل الدخول|Log In/ }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    for (const path of [
      "/dashboard/stats",
      "/dashboard/orders",
      "/dashboard/orders/ord-1",
      "/dashboard/refunds",
      "/dashboard/returns",
      "/dashboard/payments",
      "/dashboard/products",
      "/dashboard/notification-outbox",
    ]) {
      await page.goto(path);
      await expect(page.locator("#root")).not.toBeEmpty();
      await page.waitForLoadState("networkidle");
    }
    // the order page shows the return workflow and the blocked refund reason
    await page.goto("/dashboard/orders/ord-1");
    await expect(page.getByTestId("order-return-panel")).toBeVisible();
    await expect(page.getByTestId("refund-unavailable")).toBeVisible();
    // the return approval dialog opens
    await page.getByTestId("return-action-approve").click();
    await expect(page.getByTestId("return-action-dialog")).toBeVisible();

    expect(await violations()).toEqual([]);
  });

  test("the policy is really enforced: inline script, inline event handlers and an unknown origin are blocked", async ({
    page,
  }) => {
    const violations = await watchViolations(page);
    await page.goto("/dashboard/stats");
    await page.waitForLoadState("networkidle");
    // What an HTML injection would try (Playwright's own evaluate may bypass eval checks, so the
    // probes are elements the page itself runs).
    await page.evaluate(() => {
      const s = document.createElement("script");
      s.textContent = "window.__inlineRan = true";
      document.body.appendChild(s);
      const img = document.createElement("img");
      img.setAttribute("src", "data:image/gif;base64,invalid");
      img.setAttribute("onerror", "window.__handlerRan = true");
      document.body.appendChild(img);
      const b = document.createElement("button");
      b.setAttribute("onclick", "window.__clickRan = true");
      document.body.appendChild(b);
      b.click();
      const ext = document.createElement("script");
      ext.src = "https://scripts.rive-e2e.invalid/x.js";
      document.body.appendChild(ext);
    });
    const fetchBlocked = await page.evaluate(() =>
      fetch("https://exfiltrate.rive-e2e.invalid/x").then(
        () => false,
        () => true,
      ),
    );
    await page.waitForTimeout(300);
    const ran = await page.evaluate(() => {
      const w = window as unknown as Record<string, unknown>;
      return { inline: Boolean(w.__inlineRan), onerror: Boolean(w.__handlerRan), onclick: Boolean(w.__clickRan) };
    });
    expect(ran).toEqual({ inline: false, onerror: false, onclick: false });
    expect(fetchBlocked).toBe(true);
    const seen = (await violations()).join("\n");
    expect(seen).toMatch(/script-src/);
    expect(seen).toMatch(/script-src-elem https:\/\/scripts\.rive-e2e\.invalid/);
    expect(seen).toMatch(/connect-src https:\/\/exfiltrate\.rive-e2e\.invalid/);
  });
});

test.describe("framing", () => {
  let server: Server;
  let framer = "";
  test.beforeAll(async ({ baseURL }) => {
    // A page on another origin that tries to frame the admin.
    server = createServer((_req, res) => {
      res.setHeader("Content-Type", "text/html");
      res.end(`<!doctype html><iframe id="f" src="${baseURL}/login" width="400" height="300"></iframe>`);
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
    framer = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  });
  test.afterAll(() => new Promise<void>((r) => server.close(() => r())));

  test("another site cannot frame the admin (frame-ancestors none + X-Frame-Options DENY)", async ({ page }) => {
    await page.goto(framer);
    await page.waitForTimeout(1500);
    const frame = page.frames().find((f) => f !== page.mainFrame());
    expect(frame).toBeDefined();
    // a blocked frame never shows the admin
    expect(await frame!.locator('input[placeholder="••••••••"]').count()).toBe(0);
  });
});
