import { readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import contract from "../../e2e/contract.json";
import { readSource } from "./readSource";
import {
  BACKEND_PAYMENT_STATUSES,
  CUSTOMERS_EXPORT_ENDPOINT,
  EXPORT_QUERY_KEYS,
  PAYMENTS_EXPORT_ENDPOINT,
} from "../api/exportApi";

vi.mock("../api/apiClient", () => ({ default: {} }));

/**
 * Static check of every `apiClient.<verb>(path, body)` call in the admin against the backend
 * contract (e2e/contract.json, generated from the backend controllers and DTOs by
 * `node scripts/generate-contract.cjs <backend>`):
 *  1. the method + path must exist on the backend (a wrong path is a 404 in production);
 *  2. keys of an inline object body must be fields the backend DTO accepts (the backend runs
 *     ValidationPipe with forbidNonWhitelisted, so an unknown key is a 400).
 * Regenerate the contract after backend route/DTO changes.
 */

type Field = { optional: boolean };
type QueryField = { optional: boolean; types?: string[]; values?: string[] };
type Entry = {
  body: { fields?: Record<string, Field> } | null;
  query?: { fields?: Record<string, QueryField> } | null;
};
const CONTRACT = contract as unknown as Record<string, Entry>;

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? e.name === "test"
        ? []
        : files(join(dir, e.name))
      : /\.(ts|tsx)$/.test(e.name) && !/\.test\.(ts|tsx)$/.test(e.name)
        ? [join(dir, e.name)]
        : [],
  );

/** Default path returned by `getXEndpoint()` helpers (`import.meta.env.X || '/api/...'` or `return '/api/...'`). */
const endpointHelpers = new Map<string, string>();
for (const file of files(SRC)) {
  const src = readSource(file);
  for (const m of src.matchAll(
    /export const (get\w+Endpoint) = \(\): string => \{\s*return (?:import\.meta\.env\.\w+ \|\| )?'([^']+)';/g,
  )) {
    endpointHelpers.set(m[1], m[2]);
  }
}

type Call = { file: string; method: string; path: string; bodyKeys: string[] | null };

/**
 * Path segments that are a typed union rather than an id: each value must be a real route.
 * Read from the source so a new union member is checked automatically.
 */
const sheetsSource = readSource(join(SRC, "api", "googleSheetsApi.ts"));
const sheetsTypes = [
  ...(sheetsSource.match(/export type GoogleSheetsExportType =([^;]+);/)?.[1] ?? "").matchAll(/'([^']+)'/g),
].map((m) => m[1]);
const UNIONS: Record<string, string[]> = {
  "/api/v1/admin/integrations/google-sheets/export/${type}": sheetsTypes,
};
const expandUnions = (path: string): string[] => {
  for (const [template, values] of Object.entries(UNIONS)) {
    if (path === template) return values.map((v) => template.replace("${type}", v));
  }
  return [path];
};

function resolve(src: string, consts: Map<string, string>): string {
  let out = src;
  for (let i = 0; i < 3; i += 1) {
    out = out
      .replace(/\$\{([A-Z][A-Z0-9_]+)\}/g, (m, name: string) => consts.get(name) ?? m)
      .replace(/\$\{(get\w+Endpoint)\(\)\}/g, (m, name: string) => endpointHelpers.get(name) ?? m);
  }
  return out;
}

/** Keys of a flat object literal like `{ a, b: x, 'c': y }`; null when it has spreads or nesting we can't read. */
function objectKeys(literal: string): string[] | null {
  const inner = literal.trim().replace(/^\{/, "").replace(/\}$/, "");
  if (/\.\.\./.test(inner) || /[{[(]/.test(inner)) return null;
  return inner
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) =>
      p
        .split(":")[0]
        .trim()
        .replace(/^['"]|['"]$/g, ""),
    );
}

function collectCalls(): Call[] {
  const calls: Call[] = [];
  for (const file of files(SRC)) {
    const raw = readSource(file);
    const consts = new Map<string, string>();
    for (const m of raw.matchAll(/const ([A-Z][A-Z0-9_]+) = '([^']+)';/g)) consts.set(m[1], m[2]);
    const src = resolve(raw, consts);
    // local `const endpoint = ...` assignments, by position: a call uses the closest one above it
    const locals: Array<{ name: string; at: number; path: string }> = [];
    for (const m of src.matchAll(/(?:const|let) (\w+)(?:: string)? = ([`'])([^`']+)\2;/g)) {
      locals.push({ name: m[1], at: m.index ?? 0, path: m[3] });
    }
    for (const m of src.matchAll(/(?:const|let) (\w+)(?:: string)? = (get\w+Endpoint)\(\);/g)) {
      const path = endpointHelpers.get(m[2]);
      if (path) locals.push({ name: m[1], at: m.index ?? 0, path });
    }
    const localAt = (name: string, at: number) =>
      locals.filter((l) => l.name === name && l.at < at).sort((a, b) => b.at - a.at)[0]?.path;
    const rx =
      /apiClient\s*\.\s*(get|post|put|patch|delete)\s*(?:<(?:[^<>]|<[^<>]*>)*>)?\s*\(\s*(?:([`'])([^`']*)\2|([A-Za-z_]\w*))\s*(?:,\s*(\{[^{}]*\}))?/g;
    for (const m of src.matchAll(rx)) {
      const method = m[1].toUpperCase();
      const local = m[4] ? (localAt(m[4], m.index ?? 0) ?? consts.get(m[4])) : undefined;
      const paths = m[3] !== undefined ? [m[3]] : local ? [local] : [];
      const body = method === "GET" || method === "DELETE" ? null : m[5] ? objectKeys(m[5]) : null;
      for (const raw of paths) {
        // `${endpoint}/${id}`: resolve local variables used inside the template
        const path = raw.replace(/\$\{([a-z]\w*)\}/g, (all, name: string) => localAt(name, m.index ?? 0) ?? all);
        for (const expanded of expandUnions(path)) {
          calls.push({ file: relative(SRC, file), method, path: expanded, bodyKeys: body });
        }
      }
    }
    // wrappers that take a named path constant as their first argument (exportReport(SOME_ENDPOINT, ...))
    for (const m of raw.matchAll(/exportReport\(\s*([A-Z][A-Z0-9_]+)\s*[,)]/g)) {
      const path = consts.get(m[1]);
      if (path) calls.push({ file: relative(SRC, file), method: "GET", path, bodyKeys: null });
    }
    // wrappers that take the path as their first argument
    for (const m of src.matchAll(/exportReport\(\s*'([^']+)'(?:[^)]*'(GET|POST)'\s*\))?/g)) {
      calls.push({ file: relative(SRC, file), method: m[2] ?? "GET", path: m[1], bodyKeys: null });
    }
  }
  return calls;
}

const normalise = (path: string) =>
  path
    .split("?")[0]
    .replace(/\$\{[^}]*\}/g, ":x")
    .replace(/^\/api(?:\/v1)?/, "")
    .replace(/\/+$/, "");

// Most specific route first: `GET /admin/customers/export` must not be read as `GET /admin/customers/:x`.
const contractKeys = Object.keys(CONTRACT)
  .sort((a, b) => (a.match(/:/g)?.length ?? 0) - (b.match(/:/g)?.length ?? 0))
  .map((k) => {
    const [method, path] = k.split(" ");
    const rx = new RegExp(
      "^" +
        path
          .split("/")
          .map((s) => (s.startsWith(":") ? "[^/]+" : s.replace(/[.*+?^$()|[\]\\]/g, "\\$&")))
          .join("/") +
        "$",
    );
    return { key: k, method, rx };
  });

const findRoute = (method: string, path: string) => contractKeys.find((c) => c.method === method && c.rx.test(path));

const calls = collectCalls();

describe("admin API calls match the backend contract", () => {
  it("finds the admin API calls (guards against the scanner silently matching nothing)", () => {
    expect(calls.length).toBeGreaterThan(150);
    expect(sheetsTypes.length).toBeGreaterThan(0);
  });

  it("every call targets a route that exists on the backend", () => {
    const missing = calls
      .filter((c) => !c.path.includes("${") || normalise(c.path).includes(":x"))
      .filter((c) => !findRoute(c.method, normalise(c.path)))
      .map((c) => `${c.method} ${c.path}  (${c.file})`);
    expect(missing).toEqual([]);
  });

  it("inline request bodies only send fields the backend DTO accepts", () => {
    const unknown: string[] = [];
    for (const c of calls) {
      if (!c.bodyKeys) continue;
      const route = findRoute(c.method, normalise(c.path));
      const fields = route && CONTRACT[route.key].body?.fields;
      if (!fields) continue;
      for (const key of c.bodyKeys) {
        if (!(key in fields)) unknown.push(`${c.method} ${c.path}: "${key}" (${c.file})`);
      }
    }
    expect(unknown).toEqual([]);
  });

  it("never asks for more than 100 items per page (the backend answers 400 above that)", () => {
    const tooBig: string[] = [];
    for (const file of files(SRC)) {
      const src = readSource(file);
      for (const m of src.matchAll(/\b(?:limit\s*[:=]\s*|getProducts\(\s*\d+\s*,\s*)(\d{3,})\b/g)) {
        if (Number(m[1]) > 100) tooBig.push(`${relative(SRC, file)}: ${m[0]}`);
      }
    }
    expect(tooBig).toEqual([]);
  });

  it("scans the export wrappers that use a named path constant", () => {
    const found = calls.filter((c) => c.file.endsWith("exportApi.ts")).map((c) => `${c.method} ${c.path}`);
    expect(found).toContain(`GET ${CUSTOMERS_EXPORT_ENDPOINT}`);
    expect(found).toContain(`GET ${PAYMENTS_EXPORT_ENDPOINT}`);
  });

  it("export filters: the allow-lists are exactly the backend query keys (without format)", () => {
    for (const [endpoint, keys] of Object.entries(EXPORT_QUERY_KEYS)) {
      const route = findRoute("GET", normalise(endpoint));
      expect(route, `route for ${endpoint}`).toBeTruthy();
      const fields = Object.keys(CONTRACT[route!.key].query?.fields ?? {}).filter((k) => k !== "format");
      expect([...keys].sort(), endpoint).toEqual(fields.sort());
    }
  });

  it("payment export statuses are exactly the backend enum values", () => {
    const route = findRoute("GET", normalise(PAYMENTS_EXPORT_ENDPOINT));
    const values = CONTRACT[route!.key].query?.fields?.paymentStatus?.values ?? [];
    expect(values.length).toBeGreaterThan(0);
    expect([...BACKEND_PAYMENT_STATUSES].sort()).toEqual([...values].sort());
  });

  it("no screen passes export filters the backend does not accept", () => {
    // The pages build their export params in a few lines: read them and compare the keys.
    const pages: Array<[string, string]> = [
      ["pages/CustomersPage.tsx", CUSTOMERS_EXPORT_ENDPOINT],
      ["pages/PaymentsPage.tsx", PAYMENTS_EXPORT_ENDPOINT],
    ];
    for (const [file, endpoint] of pages) {
      const src = readSource(join(SRC, file));
      const sent = [
        // params.key = ...
        ...[...src.matchAll(/\bparams\.(\w+)\s*=/g)].map((m) => m[1]),
        // exportXxx({ key: ... }, format) and { key: ... } inside a conditional argument
        ...[...src.matchAll(/\bexport(?:Order|Filtered|All)?(?:Payments|Customers)\(([^;]*?)\bformat\b/gs)].flatMap(
          (m) => [...m[1].matchAll(/[{,]\s*(\w+)\s*:/g)].map((k) => k[1]),
        ),
      ];
      expect(src, `${file} calls the export`).toMatch(/\bexport(?:Order|Filtered|All)?(?:Payments|Customers)\(/);
      for (const key of sent) expect(EXPORT_QUERY_KEYS[endpoint], `${file} sets params.${key}`).toContain(key);
    }
  });

  it("never sends a page limit above 100 through a named constant or a default either", () => {
    const numbers = new Map<string, Set<number>>();
    const sources = files(SRC).map((f) => [f, readSource(f)] as const);
    for (const [, src] of sources) {
      for (const m of src.matchAll(/(?:const|let)\s+([A-Za-z_]\w*)\s*(?::\s*number)?\s*=\s*(\d{1,})\b/g)) {
        if (!numbers.has(m[1])) numbers.set(m[1], new Set());
        numbers.get(m[1])!.add(Number(m[2]));
      }
    }
    const tooBig: string[] = [];
    for (const [file, src] of sources) {
      // limit: NAME / limit = NAME / getProducts(page, NAME ...) / getAllX(NAME)
      for (const m of src.matchAll(/\blimit\s*[:=]\s*([A-Za-z_]\w*)\b|getProducts\(\s*[^,()]+,\s*([A-Za-z_]\w*)\b/g)) {
        const name = m[1] ?? m[2];
        for (const value of numbers.get(name) ?? []) {
          if (value > 100) tooBig.push(`${relative(SRC, file)}: ${m[0]} (= ${value})`);
        }
      }
    }
    expect(tooBig).toEqual([]);
    // The scan must see the constant getAllProducts uses.
    expect(numbers.get("MAX_PAGE_SIZE")).toEqual(new Set([100]));
  });
});
