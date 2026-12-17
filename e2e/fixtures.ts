import { test as base, expect, type Page, type Route } from "@playwright/test";
import contractJson from "./contract.json" with { type: "json" };

/**
 * Playwright fixtures: a mocked API that VALIDATES every request the admin sends against the real
 * backend contract (e2e/contract.json, generated from the backend DTOs by scripts/generate-contract.cjs).
 * A wrong path, an unknown/missing body field, a wrong type or an unknown query param is reported as a
 * "contract violation" and fails the test — exactly the situations that produce HTTP 404/400 in production.
 */

type FieldInfo = { optional: boolean; types: string[]; values?: string[] };
type DtoInfo = { dto: string; fields?: Record<string, FieldInfo>; unknown?: boolean } | null;
type ContractEntry = { body: DtoInfo; query: DtoInfo; namedQuery: string[] };
const contract = contractJson as unknown as Record<string, ContractEntry>;

const compiled = Object.entries(contract).map(([key, entry]) => {
  const [method, p] = key.split(" ");
  const pattern = new RegExp("^" + p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/:x/g, "[^/]+") + "/?$");
  const dynamic = (p.match(/:x/g) || []).length;
  return { method, path: p, pattern, dynamic, entry };
});

export const normalizePath = (pathname: string) => pathname.replace(/^\/api(\/v1)?(?=\/)/, "");

export function findRoute(method: string, pathname: string) {
  const p = normalizePath(pathname);
  return compiled.filter((r) => r.method === method && r.pattern.test(p)).sort((a, b) => a.dynamic - b.dynamic)[0];
}

function typeOk(value: unknown, types: string[]): boolean {
  if (!types.length || types.includes("enum")) return true;
  return types.some((t) => {
    if (t === "array") return Array.isArray(value);
    if (t === "number") return typeof value === "number";
    if (t === "string") return typeof value === "string";
    if (t === "boolean") return typeof value === "boolean";
    return true;
  });
}

export function validateRequest(method: string, pathname: string, search: URLSearchParams, body: unknown): string[] {
  const route = findRoute(method, pathname);
  const where = `${method} ${pathname}`;
  if (!route) return [`${where}: route does not exist in the backend (would be 404)`];
  const problems: string[] = [];
  const { body: bodyDto, query: queryDto, namedQuery } = route.entry;

  if (method !== "GET" && method !== "DELETE") {
    const sent = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
    if (!bodyDto) {
      if (Object.keys(sent).length)
        problems.push(`${where}: backend takes no body but got {${Object.keys(sent).join(",")}}`);
    } else if (bodyDto.fields) {
      for (const k of Object.keys(sent)) {
        if (!(k in bodyDto.fields))
          problems.push(
            `${where}: unexpected body field "${k}" (${bodyDto.dto} → 400). Allowed: ${Object.keys(bodyDto.fields).join(", ")}`,
          );
        else if (sent[k] !== null && !typeOk(sent[k], bodyDto.fields[k].types))
          problems.push(
            `${where}: field "${k}" has wrong type ${typeof sent[k]} (expects ${bodyDto.fields[k].types.join("|")})`,
          );
        else if (
          bodyDto.fields[k].values &&
          typeof sent[k] === "string" &&
          !bodyDto.fields[k].values!.includes(sent[k] as string)
        )
          problems.push(
            `${where}: field "${k}" = "${sent[k]}" is not an allowed value (${bodyDto.dto} → 400). Allowed: ${bodyDto.fields[k].values!.join(", ")}`,
          );
        else if (sent[k] === null && !bodyDto.fields[k].optional)
          problems.push(`${where}: required field "${k}" is null`);
      }
      for (const [k, f] of Object.entries(bodyDto.fields)) {
        if (!f.optional && !(k in sent))
          problems.push(`${where}: missing required body field "${k}" (${bodyDto.dto} → 400)`);
      }
    }
  }

  const sentQuery = [...search.keys()];
  if (sentQuery.length) {
    const allowed = new Set([...(queryDto?.fields ? Object.keys(queryDto.fields) : []), ...namedQuery]);
    if (queryDto?.unknown) return problems;
    for (const k of sentQuery) {
      if (!allowed.has(k))
        problems.push(`${where}: unexpected query param "${k}" (allowed: ${[...allowed].join(", ") || "none"})`);
      const info = queryDto?.fields?.[k];
      const val = search.get(k);
      if (info?.values && val !== null && !info.values.includes(val)) {
        problems.push(
          `${where}: query "${k}=${val}" is not an allowed value (→ 400). Allowed: ${info.values.join(", ")}`,
        );
      }
    }
  }
  return problems;
}

export type MockHandler = (ctx: {
  url: URL;
  body: any;
  params: string[];
}) => unknown | { __status: number; body?: unknown };
type Override = { method: string; pattern: RegExp; handler: MockHandler };

export class MockApi {
  violations: string[] = [];
  requests: Array<{ method: string; path: string; query: Record<string, string>; body: any }> = [];
  pageErrors: string[] = [];
  private overrides: Override[] = [];

  /** Register a response for e.g. on('GET', '/admin/products', () => [...]). Last registration wins. */
  on(method: string, path: string, handler: MockHandler | unknown) {
    const re = new RegExp("^" + path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/:x/g, "([^/]+)") + "/?$");
    this.overrides.unshift({
      method,
      pattern: re,
      handler: typeof handler === "function" ? (handler as MockHandler) : () => handler,
    });
  }

  /** Requests sent so far matching method + path regex. */
  sent(method: string, pathRe: RegExp) {
    return this.requests.filter((r) => r.method === method && pathRe.test(r.path));
  }

  async attach(page: Page) {
    page.on("pageerror", (e) => this.pageErrors.push(e.message));
    await page.route("**/api/v1/**", async (route: Route) => {
      const req = route.request();
      const url = new URL(req.url());
      const method = req.method();
      let body: any;
      try {
        body = req.postDataJSON();
      } catch {
        body = undefined;
      }
      const p = normalizePath(url.pathname);
      this.requests.push({ method, path: p, query: Object.fromEntries(url.searchParams), body });
      this.violations.push(...validateRequest(method, url.pathname, url.searchParams, body));

      for (const o of this.overrides) {
        const m = o.method === method && p.match(o.pattern);
        if (m) {
          const out = o.handler({ url, body, params: m.slice(1) }) as any;
          if (out && typeof out === "object" && "__status" in out) {
            return route.fulfill({
              status: out.__status,
              contentType: "application/json",
              body: JSON.stringify(out.body ?? {}),
            });
          }
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(out ?? {}) });
        }
      }
      if (method !== "GET")
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ items: [], data: [], total: 0, page: 1, limit: 10, totalPages: 0 }),
      });
    });
  }
}

export const test = base.extend<{ api: MockApi }>({
  api: async ({ page }, use) => {
    const api = new MockApi();
    await page.addInitScript(() => {
      localStorage.setItem("rive_admin_signed_in", "1");
      localStorage.setItem("rive_admin_onboarding_seen", "true");
    });
    api.on("GET", "/auth/me", {
      id: "u1",
      email: "admin@example.com",
      name: "Admin",
      role: "ADMIN",
      roleName: "full_admin",
      permissions: [],
    });
    api.on("GET", "/admin/maintenance-mode", { maintenanceMode: false });
    await api.attach(page);
    await use(api);
    expect(api.violations, "API contract violations (would be 400/404 in production)").toEqual([]);
    expect(api.pageErrors, "uncaught JavaScript errors").toEqual([]);
  },
});

export { expect };
