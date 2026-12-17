/**
 * Phase 4D (SEC-A1): the admin's Content-Security-Policy and security headers, checked against
 * the real files (vercel.json, index.html, vite.config.ts).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  HEADER_CSP,
  PERMISSIONS_POLICY,
  SECURITY_HEADERS,
  apiOriginOf,
  buildDocumentCsp,
  extraImageOrigins,
} from "./csp";

const root = process.cwd(); // vitest runs from the repository root
const vercel = JSON.parse(readFileSync(resolve(root, "vercel.json"), "utf8")) as {
  rewrites: Array<{ source: string; destination: string }>;
  headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
};
const indexHtml = readFileSync(resolve(root, "index.html"), "utf8");
const viteConfig = readFileSync(resolve(root, "vite.config.ts"), "utf8");

const directives = (policy: string) =>
  Object.fromEntries(
    policy
      .split(";")
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => {
        const [name, ...values] = d.split(/\s+/);
        return [name, values];
      }),
  ) as Record<string, string[]>;

describe("document CSP (meta, built from VITE_API_URL)", () => {
  const policy = directives(buildDocumentCsp("https://api.example-rive.test/some/path"));

  it("restrictive defaults: no inline or eval script, no plugins, no frames, base/form locked", () => {
    expect(policy["default-src"]).toEqual(["'self'"]);
    expect(policy["script-src"]).toEqual(["'self'"]);
    expect(policy["object-src"]).toEqual(["'none'"]);
    expect(policy["frame-src"]).toEqual(["'none'"]);
    expect(policy["base-uri"]).toEqual(["'self'"]);
    expect(policy["form-action"]).toEqual(["'self'"]);
    expect(policy["worker-src"]).toEqual(["'self'"]);
  });

  it("no 'unsafe-inline', 'unsafe-eval' or wildcard anywhere", () => {
    const all = buildDocumentCsp("https://api.example-rive.test");
    expect(all).not.toMatch(/unsafe-inline|unsafe-eval|unsafe-hashes|strict-dynamic/);
    for (const values of Object.values(policy)) {
      for (const v of values) {
        expect(v).not.toBe("*");
        expect(v).not.toMatch(/\*/);
        expect(v).not.toMatch(/^https?:$/);
      }
    }
  });

  it("connect-src is this origin and the API origin only (its path is dropped)", () => {
    expect(policy["connect-src"]).toEqual(["'self'", "https://api.example-rive.test"]);
    expect(directives(buildDocumentCsp(""))["connect-src"]).toEqual(["'self'"]);
    expect(directives(buildDocumentCsp("/api"))["connect-src"]).toEqual(["'self'"]);
    expect(directives(buildDocumentCsp(undefined))["connect-src"]).toEqual(["'self'"]);
  });

  it("only the documented external origins are allowed", () => {
    expect(policy["style-src"]).toEqual(["'self'", "https://fonts.googleapis.com"]);
    expect(policy["font-src"]).toEqual(["'self'", "https://fonts.gstatic.com"]);
    expect(policy["img-src"]).toEqual([
      "'self'",
      "data:",
      "blob:",
      "https://res.cloudinary.com",
      "https://api.cloudinary.com",
    ]);
    expect(policy["media-src"]).toEqual(["'self'", "blob:", "https://res.cloudinary.com"]);
  });

  it("extra image hosts: only exact https origins, added to img-src and media-src", () => {
    const p = directives(buildDocumentCsp("", "https://images.example-cdn.test, https://images.example-cdn.test"));
    expect(p["img-src"]).toContain("https://images.example-cdn.test");
    expect(p["img-src"].filter((v) => v === "https://images.example-cdn.test")).toHaveLength(1);
    expect(p["media-src"]).toContain("https://images.example-cdn.test");
    for (const bad of [
      "*",
      "https://*.example.com",
      "http://images.example.com",
      "https://images.example.com/path",
      "images.example.com",
      "https:",
    ]) {
      expect(() => extraImageOrigins(bad)).toThrow(/exact https origin/);
    }
    expect(extraImageOrigins(undefined)).toEqual([]);
  });

  it("a malformed API URL fails the build instead of producing a broken policy", () => {
    expect(() => apiOriginOf("not a url")).toThrow(/VITE_API_URL/);
    expect(() => apiOriginOf("ftp://api.example")).toThrow(/http/);
    expect(apiOriginOf("http://localhost:3000")).toBe("http://localhost:3000");
  });
});

describe("vercel.json security headers", () => {
  const all = vercel.headers.find((h) => h.source === "/(.*)");

  it("the same headers as the policy module, on every route (SPA deep links included)", () => {
    expect(all).toBeDefined();
    const sent = Object.fromEntries(all!.headers.map((h) => [h.key, h.value]));
    expect(sent).toEqual(SECURITY_HEADERS);
  });

  it("frame protection twice (CSP frame-ancestors and X-Frame-Options), nosniff, referrer policy", () => {
    expect(SECURITY_HEADERS["Content-Security-Policy"]).toBe(HEADER_CSP);
    expect(directives(HEADER_CSP)["frame-ancestors"]).toEqual(["'none'"]);
    expect(SECURITY_HEADERS["X-Frame-Options"]).toBe("DENY");
    expect(SECURITY_HEADERS["X-Content-Type-Options"]).toBe("nosniff");
    expect(SECURITY_HEADERS["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
  });

  it("Permissions-Policy: only camera (barcode scanner), clipboard writes and fullscreen for this origin", () => {
    const entries = PERMISSIONS_POLICY.split(",").map((e) => e.trim());
    const allowed = entries.filter((e) => !e.endsWith("=()"));
    expect(allowed).toEqual(["camera=(self)", "clipboard-write=(self)", "fullscreen=(self)"]);
    for (const f of ["microphone", "geolocation", "payment", "usb", "display-capture"])
      expect(entries).toContain(`${f}=()`);
  });

  it("HSTS only from the HTTPS host (Vercel), not includeSubDomains / preload; the local dev server sends none", () => {
    expect(SECURITY_HEADERS["Strict-Transport-Security"]).toBe("max-age=31536000");
    expect(SECURITY_HEADERS["Strict-Transport-Security"]).not.toMatch(/includeSubDomains|preload/);
    expect(viteConfig).not.toMatch(/Strict-Transport-Security|server:\s*\{[^}]*headers/);
  });

  it("no duplicate header key in a rule; the SPA rewrite is unchanged", () => {
    for (const rule of vercel.headers) {
      const keys = rule.headers.map((h) => h.key.toLowerCase());
      expect(new Set(keys).size).toBe(keys.length);
    }
    expect(vercel.rewrites).toEqual([{ source: "/(.*)", destination: "/index.html" }]);
  });

  it("the HTML shell and the service worker are revalidated (never served stale with an old policy)", () => {
    for (const source of ["/index.html", "/sw.js"]) {
      const rule = vercel.headers.find((h) => h.source === source);
      expect(rule?.headers).toEqual([{ key: "Cache-Control", value: "no-cache" }]);
    }
  });
});

describe("index.html fits the policy", () => {
  it("no inline script; only the module entry", () => {
    const scripts = [...indexHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    expect(scripts).toHaveLength(1);
    expect(scripts[0][1]).toContain('src="/src/main.tsx"');
    expect(scripts[0][2].trim()).toBe("");
    expect(indexHtml).not.toMatch(/<style\b|\sstyle="|\son[a-z]+="/i);
  });

  it("every external origin it loads is allowed by the policy", () => {
    const origins = [...indexHtml.matchAll(/(?:href|src)="(https:\/\/[^/"]+)/g)].map((m) => m[1]);
    const policy = buildDocumentCsp("");
    for (const origin of new Set(origins)) expect(policy).toContain(origin);
  });
});
