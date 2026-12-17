import { describe, expect, it } from "vitest";
import { locateBackend } from "./backendLocator";

const has =
  (...dirs: string[]) =>
  (p: string) =>
    dirs.some((d) => p === `${d}/contracts/MANIFEST.json`);

describe("locateBackend (the contract check is never silently skipped)", () => {
  it("L-01 finds the first usable Backend checkout and does not fail", () => {
    expect(locateBackend(["/nope", "/be"], {}, has("/be"))).toEqual({ dir: "/be", mustFail: false });
  });
  it("L-02 no Backend and no explicit opt-out: the check must FAIL", () => {
    expect(locateBackend(["/nope"], {}, has())).toEqual({ dir: null, mustFail: true });
    expect(locateBackend([undefined], { ALLOW_MISSING_BACKEND_CONTRACT: "0" }, has())).toEqual({
      dir: null,
      mustFail: true,
    });
    expect(locateBackend(["/nope"], { ALLOW_MISSING_BACKEND_CONTRACT: "true" }, has())).toEqual({
      dir: null,
      mustFail: true,
    }); // only "1" counts
  });
  it("L-03 only an explicit ALLOW_MISSING_BACKEND_CONTRACT=1 lets a run without a Backend pass", () => {
    expect(locateBackend(["/nope"], { ALLOW_MISSING_BACKEND_CONTRACT: "1" }, has())).toEqual({
      dir: null,
      mustFail: false,
    });
  });
  it("L-04 a checkout without the published contracts is not a usable Backend", () => {
    expect(locateBackend(["/half"], {}, (p) => p === "/half/src")).toEqual({ dir: null, mustFail: true });
  });
});
