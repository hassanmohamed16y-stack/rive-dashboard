import { readFileSync } from "node:fs";

/**
 * Reads a source file for the tests that scan source text with regular expressions.
 * Plain double-quoted strings are turned into single-quoted ones first, so those scans give the same
 * result whichever quote style the code is formatted in (Prettier's rule: keep double quotes when the
 * text contains a single quote, a backtick or an escape).
 */
export function readSource(file: string): string {
  return readFileSync(file, "utf8").replace(/"([^"'`\\\n]*)"/g, "'$1'");
}
