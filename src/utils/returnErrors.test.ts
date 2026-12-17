import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { RETURN_ERROR_CODES, getReturnErrorMessage, returnErrorCode } from "./returnErrors";
import ar from "../i18n/locales/ar.json";
import en from "../i18n/locales/en.json";

type Messages = { appReturns: { errors: Record<string, string> } };
const arErrors = (ar as unknown as Messages).appReturns.errors;
const enErrors = (en as unknown as Messages).appReturns.errors;

const failure = (status: number, data: unknown) => ({ isAxiosError: true, message: "x", response: { status, data } });

describe("F-06 return error messages", () => {
  it("every RETURN_* code the backend throws has an Arabic and an English message", () => {
    for (const code of RETURN_ERROR_CODES) {
      expect(arErrors[code], `ar ${code}`).toBeTruthy();
      expect(enErrors[code], `en ${code}`).toBeTruthy();
    }
    expect(Object.keys(arErrors).sort()).toEqual([...RETURN_ERROR_CODES].sort());
    expect(Object.keys(enErrors).sort()).toEqual([...RETURN_ERROR_CODES].sort());
  });

  it("the list is exactly the RETURN_* codes in the backend returns service (checked against its source)", () => {
    let source: string;
    try {
      source = readFileSync(
        fileURLToPath(new URL("../../../backend/src/returns/returns.service.ts", import.meta.url)),
        "utf8",
      );
    } catch {
      return; // the backend source is not beside this repository (CI of Admin alone): nothing to compare
    }
    const found = [...new Set(source.match(/"RETURN_[A-Z_]+"/g)?.map((c) => c.replace(/"/g, "")) ?? [])].sort();
    expect([...RETURN_ERROR_CODES].sort()).toEqual(found);
  });

  it("a known code gives the translation, never the raw code or the backend English text", () => {
    for (const code of RETURN_ERROR_CODES) {
      const message = getReturnErrorMessage(failure(400, { message: "Backend English text", code }), "fallback");
      expect(message).not.toContain(code);
      expect(message).not.toContain("Backend English text");
      expect(message).not.toBe("fallback");
      expect(message).not.toMatch(/\{\{/); // placeholders are filled
    }
  });

  it("the note rule shows the real limits", () => {
    const message = getReturnErrorMessage(failure(400, { message: "x", code: "RETURN_NOTE_REQUIRED" }), "f");
    expect(message).toMatch(/5/);
    expect(message).toMatch(/1000/);
  });

  it("an unknown code or no code keeps the normal handling (server text or the fallback)", () => {
    expect(returnErrorCode(failure(400, { code: "RETURN_SOMETHING_NEW" }))).toBeUndefined();
    expect(
      getReturnErrorMessage(failure(400, { message: "Some server text", code: "RETURN_SOMETHING_NEW" }), "fallback"),
    ).toContain("Some server text");
    expect(getReturnErrorMessage(new Error("boom"), "fallback")).toBe("boom"); // unchanged generic handling
    expect(getReturnErrorMessage(failure(500, {}), "fallback")).toBeTruthy();
  });
});
