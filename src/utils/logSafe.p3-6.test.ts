import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { logSafe } from "./logSafe";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

describe("P3-6-P2d-17: errors are never logged as whole objects", () => {
  it("logSafe drops the request config, headers and body", () => {
    const err = Object.assign(new Error("Request failed"), {
      code: "ERR_BAD_REQUEST",
      config: { headers: { Authorization: "Bearer SECRET" }, data: '{"phone":"01000000000"}' },
      response: { status: 500, data: { x: 1 } },
    });
    const logged = JSON.stringify(logSafe(err));
    expect(logged).not.toContain("SECRET");
    expect(logged).not.toContain("01000000000");
    expect(logged).toContain("500");
    expect(logged).toContain("Request failed");
  });

  it("no console call in the API layer, pages, components or contexts receives a raw error", () => {
    const offenders: string[] = [];
    const re = /console\.(error|warn|log)\([^;]*,\s*(err|error|e)\s*\)/;
    for (const dir of ["api", "pages", "components", "context"]) {
      for (const file of walk(join(SRC, dir))) {
        readFileSync(file, "utf8")
          .split("\n")
          .forEach((line, i) => {
            if (re.test(line)) offenders.push(`${file.slice(SRC.length + 1)}:${i + 1}`);
          });
      }
    }
    expect(offenders).toEqual([]);
  });
});
