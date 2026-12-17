import { existsSync } from "node:fs";
import { join } from "node:path";

export interface BackendLookup {
  /** The Backend checkout, when one was found. */
  dir: string | null;
  /** true when the check cannot be skipped: no Backend was found and nobody explicitly allowed that. */
  mustFail: boolean;
}

/**
 * Finds the Backend checkout a contract check needs. Strict by default: not finding it is a FAILURE, not a skip, unless
 * ALLOW_MISSING_BACKEND_CONTRACT=1 says so explicitly (a local run without a Backend; never CI).
 */
export function locateBackend(
  candidates: Array<string | undefined>,
  env: Record<string, string | undefined>,
  exists: (p: string) => boolean = existsSync,
): BackendLookup {
  const dir =
    candidates.filter((d): d is string => Boolean(d)).find((d) => exists(join(d, "contracts/MANIFEST.json"))) ?? null;
  return { dir, mustFail: dir === null && env.ALLOW_MISSING_BACKEND_CONTRACT !== "1" };
}
