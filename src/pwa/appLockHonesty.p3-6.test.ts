import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ar from "../i18n/locales/ar.json";
import en from "../i18n/locales/en.json";

const HERE = dirname(fileURLToPath(import.meta.url));

describe("P2b-S4-14 the app lock says what it is", () => {
  it("P3-6-S4-14a: the Arabic hint says it only covers the screen and is not access control", () => {
    const hint = (ar as { appSecurity: Record<string, string> }).appSecurity.lockHint;
    expect(hint).toMatch(/يغطّي الشاشة|غطاء للشاشة/);
    expect(hint).toMatch(/مش (وسيلة )?حماية|مش تحكم/);
  });
  it("P3-6-S4-14b: the English hint says the same", () => {
    const hint = (en as { appSecurity: Record<string, string> }).appSecurity.lockHint;
    expect(hint).toMatch(/screen cover/i);
    expect(hint).toMatch(/not (an )?access control|not a security/i);
  });
  it("P3-6-S4-14c: the limitation is documented", () => {
    const doc = readFileSync(resolve(HERE, "../../docs/APP_LOCK.md"), "utf8");
    expect(doc).toMatch(/not an access control/i);
    expect(doc).toContain("unlockWithDevice");
  });
});
