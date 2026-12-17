import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PATH_PERMISSIONS, SELF_SERVICE_PATHS } from "./RoleContext";

const HERE = dirname(fileURLToPath(import.meta.url));

describe("P2b-S4-12 every dashboard route is in the permission map or explicitly self-service", () => {
  const app = readFileSync(resolve(HERE, "../App.tsx"), "utf8");
  const routes = [...app.matchAll(/<Route path="([a-z-]+)" element=\{<\w+Page \/>\} \/>/g)]
    .map((m) => `/dashboard/${m[1]}`)
    .filter((p) => !p.endsWith("/*"));

  it("P3-6-S4-12a: finds the dashboard routes in App.tsx", () => {
    expect(routes.length).toBeGreaterThan(20);
    expect(routes).toContain("/dashboard/notification-outbox");
  });

  it("P3-6-S4-12b: no route is left out of both lists", () => {
    const mapped = new Set([...PATH_PERMISSIONS.map(([p]) => p), ...SELF_SERVICE_PATHS]);
    expect(routes.filter((r) => !mapped.has(r))).toEqual([]);
  });

  it("P3-6-S4-12c: the outbox page needs orders.view, like its backend route", () => {
    expect(PATH_PERMISSIONS).toContainEqual(["/dashboard/notification-outbox", "orders.view"]);
  });
});
