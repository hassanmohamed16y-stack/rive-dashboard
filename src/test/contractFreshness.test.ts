/**
 * The Admin's copies of the contracts the Backend publishes (rive-backend/contracts, pinned there by MANIFEST.json and proven fresh by the
 * Backend's own tests).
 *  Tier 1 (always, also in CI): each copy matches the version + sha256 recorded in e2e/CONTRACTS.json, so a copy cannot be edited by hand.
 *  Tier 2 (whenever a Backend checkout is found; STRICT: not finding one FAILS unless ALLOW_MISSING_BACKEND_CONTRACT=1): the copies are
 *  byte-identical to the Backend's current artifacts and carry the same version: a stale copy fails.
 *  Semantics: what this dashboard reads and offers is checked against admin-semantics.contract.json (fields, states, error codes, rules).
 */
import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { locateBackend } from "./backendLocator";
import { readSource } from "./readSource";
import { OUTBOX_STATES } from "../api/notificationOutboxApi";
import { REFUND_STATES } from "../api/refundsApi";
import { RECONCILIATION_COUNT_FIELDS, parseReconciliationResult } from "../api/paymentsApi";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
// An explicit RIVE_BACKEND_DIR is the ONLY source: a wrong path must fail, not quietly fall back to some other checkout next door.
const candidates = process.env.RIVE_BACKEND_DIR
  ? [process.env.RIVE_BACKEND_DIR]
  : [
      resolve(root, ".backend"),
      resolve(root, "../rem-backend"),
      resolve(root, "../backend"),
      resolve(root, "../rive-api"),
      resolve(root, "../rive-backend"),
    ];
const lookup = locateBackend(candidates, process.env);
const sha = (f: string) => createHash("sha256").update(readFileSync(f)).digest("hex");
type Entry = { source: string; version: number; sha256: string };
const manifest = JSON.parse(readFileSync(join(root, "e2e/CONTRACTS.json"), "utf8")).contracts as Record<string, Entry>;
const sem = JSON.parse(readFileSync(join(root, "e2e/admin-semantics.contract.json"), "utf8"));
const src = (f: string) => readSource(join(root, f));

describe("contract copies (tier 1: always)", () => {
  it("F-01 every copy exists and matches the sha256 recorded when it was taken", () => {
    expect(Object.keys(manifest).sort()).toEqual(["admin-semantics.contract.json", "contract.json"]);
    for (const [file, entry] of Object.entries(manifest)) {
      expect(existsSync(join(root, "e2e", file)), file).toBe(true);
      expect(sha(join(root, "e2e", file)), `${file} was changed without re-copying it from the Backend`).toBe(
        entry.sha256,
      );
      expect(Number.isInteger(entry.version) && entry.version >= 1).toBe(true);
    }
  });

  it("F-02 the route contract is not truncated and has the routes this build calls", () => {
    const c = JSON.parse(readFileSync(join(root, "e2e/contract.json"), "utf8")) as Record<string, unknown>;
    expect(Object.keys(c).length).toBeGreaterThan(200);
    for (const k of [
      ...sem.reconciliation.routes,
      ...sem.notificationOutbox.routes,
      "GET /admin/refunds",
      "GET /admin/customers/export",
    ])
      expect(Object.keys(c), k).toContain(k);
  });
});

describe("contract copies (tier 2: against the Backend)", () => {
  it("F-03 a Backend checkout is present, or its absence was allowed explicitly", () => {
    expect(
      lookup.mustFail,
      "Backend contracts not found: set RIVE_BACKEND_DIR (or ALLOW_MISSING_BACKEND_CONTRACT=1 for a run without it)",
    ).toBe(false);
  });

  it("F-04 each copy is byte-identical to the Backend artifact and has the Backend manifest version and hash (a stale copy fails)", () => {
    if (!lookup.dir) return; // F-03 decides whether that is acceptable
    const theirs = JSON.parse(readFileSync(join(lookup.dir, "contracts/MANIFEST.json"), "utf8")).contracts as Record<
      string,
      { version: number; sha256: string }
    >;
    for (const [file, entry] of Object.entries(manifest)) {
      const artifact = join(lookup.dir, "contracts", entry.source);
      expect(existsSync(artifact), `Backend artifact missing: ${entry.source}`).toBe(true);
      expect(theirs[entry.source], `Backend manifest has no ${entry.source}`).toBeDefined();
      expect({ version: entry.version, sha256: entry.sha256 }).toEqual(theirs[entry.source]);
      expect(readFileSync(join(root, "e2e", file), "utf8")).toBe(readFileSync(artifact, "utf8"));
    }
  });
});

describe("semantics: what the dashboard reads and offers equals the published contract", () => {
  it("C-01 refund and outbox states are exactly the contract states", () => {
    expect([...REFUND_STATES].sort()).toEqual([...sem.refunds.statuses].sort());
    expect([...OUTBOX_STATES]).toEqual(sem.notificationOutbox.statuses);
  });

  it("C-02 every reconciliation field the dashboard reads exists in the contract (a renamed Backend field fails here)", () => {
    for (const f of RECONCILIATION_COUNT_FIELDS) expect(sem.reconciliation.responseFields).toContain(f);
    const api = src("src/api/paymentsApi.ts");
    for (const f of [
      "invalidRecords",
      "deferredChecks",
      "providerRejected",
      "refundRecovery",
      "unconfirmedRefunds",
      "phases",
      "complete",
      "scan",
    ]) {
      expect(sem.reconciliation.responseFields).toContain(f);
      expect(api).toContain(`body.${f}`);
    }
    for (const f of ["hasMore", "scanned", "resumed", "stoppedReason"])
      expect(sem.reconciliation.scanFields).toContain(f);
    for (const r of sem.reconciliation.stoppedReasons) expect(api).toContain(`'${r}'`);
    for (const f of ["released", "markedUnknown", "failed", "hasMore"])
      expect(sem.reconciliation.refundRecoveryFields).toContain(f);
  });

  it('C-03 "complete" means the same on both sides: every condition the contract lists makes the dashboard result not clean', () => {
    const ok = {
      checkedCount: 1,
      repairedCount: 0,
      manualReviewCount: 0,
      mismatchesCount: 0,
      unlinkedIntentions: 0,
      failedChecks: 0,
      invalidRecords: 0,
      deferredChecks: 0,
      providerRejected: 0,
      mismatches: [],
      unconfirmedRefunds: [],
      scan: { pages: 1, scanned: 1, hasMore: false, nextCursor: null, resumed: false, stoppedReason: null },
      refundRecovery: { released: 0, markedUnknown: 0, failed: 0, hasMore: false },
      phases: { paymob: "ok", refundRecovery: "ok" },
      complete: true,
    };
    expect(parseReconciliationResult(ok).outcome).toBe("clean");
    const breakers: Record<string, object> = {
      "scan.hasMore": { scan: { ...ok.scan, hasMore: true, nextCursor: "c" } },
      "deferredChecks>0": { deferredChecks: 1 },
      "invalidRecords>0": { invalidRecords: 1 },
      "refundRecovery.hasMore": { refundRecovery: { ...ok.refundRecovery, hasMore: true } },
      "refundRecovery.failed>0": { refundRecovery: { ...ok.refundRecovery, failed: 1 } },
      "phases.paymob!=ok": { phases: { paymob: "failed", refundRecovery: "ok" } },
      "phases.refundRecovery!=ok": { phases: { paymob: "ok", refundRecovery: "failed" }, refundRecovery: null },
    };
    expect(Object.keys(breakers).sort()).toEqual([...sem.reconciliation.completeIsFalseWhen].sort()); // a new condition in the contract must be handled here
    for (const [name, over] of Object.entries(breakers))
      expect(parseReconciliationResult({ ...ok, ...over }).outcome, name).toBe("incomplete");
  });

  it("C-04 the reconciliation 409 and the outbox error codes the dashboard translates are the contract codes", () => {
    expect(sem.reconciliation.errors["409"]).toEqual(["RECONCILE_ALREADY_RUNNING"]);
    expect(src("src/api/paymentsApi.ts")).toContain("'RECONCILE_ALREADY_RUNNING'");
    const outbox = src("src/api/notificationOutboxApi.ts");
    for (const code of sem.notificationOutbox.errors) expect(outbox, code).toContain(code);
  });

  it("C-05 outbox rules: requeue only from the contract states, UNKNOWN needs the duplicate flag, delivered needs evidence, list filters exist", () => {
    const page = src("src/pages/NotificationOutboxPage.tsx");
    expect(sem.notificationOutbox.requeueableFrom).toEqual(["FAILED", "UNKNOWN"]);
    expect(page).toContain("(r.status === 'FAILED' || r.status === 'UNKNOWN')");
    expect(sem.notificationOutbox.requeueUnknownRequires).toBe("acceptPossibleDuplicate");
    expect(sem.notificationOutbox.markDeliveredFrom).toEqual(["UNKNOWN"]);
    expect(sem.notificationOutbox.markDeliveredRequires).toEqual(["note", "providerMessageId"]);
    const api = src("src/api/notificationOutboxApi.ts");
    for (const q of ["status", "orderNumber", "page", "limit"]) expect(sem.notificationOutbox.listQuery).toContain(q);
    for (const f of [
      "id",
      "orderId",
      "type",
      "status",
      "attempts",
      "lastError",
      "providerMessageId",
      "createdAt",
      "updatedAt",
    ]) {
      expect(sem.notificationOutbox.rowFields).toContain(f);
      expect(api).toContain(`r.${f}`);
    }
  });
});
