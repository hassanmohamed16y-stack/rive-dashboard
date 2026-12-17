/**
 * P2d-14: money / quantity text typed in a form must be a plain non-negative number with at most 2 decimals.
 * Number("") is 0, Number("1e999") is Infinity and parseFloat("12abc") is 12: none of those may reach the server.
 * Returns null for anything that is not acceptable.
 */
const ARABIC_DIGITS = /[٠-٩]/g;

export function parseMoneyInput(
  raw: string | number | null | undefined,
  opts: { max?: number; allowZero?: boolean } = {},
): number | null {
  const max = opts.max ?? 10_000_000;
  const allowZero = opts.allowZero ?? true;
  if (raw === null || raw === undefined) return null;
  const text = String(raw)
    .trim()
    .replace(ARABIC_DIGITS, (ch) => String(ch.charCodeAt(0) - 0x0660));
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value > max) return null;
  if (value === 0 && !allowZero) return null;
  return value;
}
