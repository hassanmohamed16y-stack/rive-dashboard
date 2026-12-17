#!/usr/bin/env node
/* global process, URL, console */
/**
 * Serves the production build (dist/) the way Vercel serves it: the "headers" and "rewrites" of
 * vercel.json, an existing file first, otherwise the SPA rewrite to /index.html. Used to test the
 * Content-Security-Policy and the security headers locally (Phase 4D) - never for production.
 *
 *   node scripts/serve-dist.mjs [--dir dist] [--port 4173]
 */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
const here = fileURLToPath(new URL(".", import.meta.url));
const root = resolve(here, "..");
const dist = resolve(root, args.dir ?? "dist");
const port = Number(args.port ?? 4173);
const vercel = JSON.parse(await readFile(join(root, "vercel.json"), "utf8"));

// Vercel "source" patterns used here are path-to-regexp style: "/(.*)", "/index.html", "/sw.js".
const toRegExp = (source) =>
  new RegExp(`^${source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\(\\\.\\\*\\\)/g, "(.*)")}$`);
const headerRules = (vercel.headers ?? []).map((r) => ({ re: toRegExp(r.source), headers: r.headers }));
const rewrites = (vercel.rewrites ?? []).map((r) => ({ re: toRegExp(r.source), destination: r.destination }));

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};

async function fileFor(pathname) {
  const target = normalize(join(dist, decodeURIComponent(pathname)));
  if (target !== dist && !target.startsWith(dist + sep)) return null; // no path traversal
  try {
    const s = await stat(target);
    if (s.isFile()) return target;
    if (s.isDirectory()) {
      const index = join(target, "index.html");
      if ((await stat(index).catch(() => null))?.isFile()) return index;
    }
  } catch {
    /* not found */
  }
  return null;
}

createServer(async (req, res) => {
  const { pathname } = new URL(req.url ?? "/", "http://localhost");
  // Headers are chosen by the requested path (before any rewrite), as on Vercel.
  for (const rule of headerRules)
    if (rule.re.test(pathname)) for (const h of rule.headers) res.setHeader(h.key, h.value);
  let file = await fileFor(pathname);
  if (!file) {
    const rewrite = rewrites.find((r) => r.re.test(pathname));
    if (rewrite) file = await fileFor(rewrite.destination);
  }
  if (!file) {
    res.statusCode = 404;
    res.end("Not found");
    return;
  }
  res.setHeader("Content-Type", TYPES[extname(file)] ?? "application/octet-stream");
  res.end(await readFile(file));
}).listen(port, "127.0.0.1", () => console.log(`serving ${dist} on http://127.0.0.1:${port} with vercel.json headers`));
