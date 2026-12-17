import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * P2d-7: every value put into a URL path must be encoded (or be a known constant / endpoint helper), so an id such as
 * "abc?force=true" or "../x" cannot rewrite the request target.
 */
describe("P3-6-P2d-7 API path parameters are encoded", () => {
  const files = readdirSync(HERE).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));
  // `type` in googleSheetsApi.ts is the closed union GoogleSheetsExportType, each member a literal backend route.
  const ALLOWED = new Set(["googleSheetsApi.ts:type"]);
  const SAFE = /encodeURIComponent|^encoded\w*$|^\w*(ENDPOINT|Endpoint)\w*(\(\))?$|^BASE$|^base$/;

  it("finds the API files", () => {
    expect(files.length).toBeGreaterThan(20);
  });

  it("no unencoded ${...} follows a slash inside a request path", () => {
    const offenders: string[] = [];
    for (const f of files) {
      readFileSync(join(HERE, f), "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (/console\.|^\s*\/\/|^\s*\*/.test(line)) return;
          if (!/`/.test(line)) return;
          for (const m of line.matchAll(/\/\$\{([^}]+)\}/g)) {
            const expr = m[1].trim();
            if (!SAFE.test(expr) && !ALLOWED.has(`${f}:${expr}`)) offenders.push(`${f}:${i + 1}  \${${expr}}`);
          }
        });
    }
    expect(offenders).toEqual([]);
  });
});
