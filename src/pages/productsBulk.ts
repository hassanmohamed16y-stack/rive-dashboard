/**
 * Pure helpers for the bulk actions on the products page (P2d-1, P2d-3).
 */

/** P2d-3: a bulk price change outside this range is almost certainly a typo (-100 would set every price to 0). */
export const PRICE_PERCENT_MIN = -90;
export const PRICE_PERCENT_MAX = 100;

export const isValidPricePercent = (pct: number): boolean =>
  Number.isFinite(pct) && pct !== 0 && pct >= PRICE_PERCENT_MIN && pct <= PRICE_PERCENT_MAX;

/** The new price with two decimals, or null when it would be zero, negative or not a number. */
export const adjustedPrice = (price: number, pct: number): number | null => {
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(pct)) return null;
  const next = Math.round(price * (1 + pct / 100) * 100) / 100;
  return Number.isFinite(next) && next > 0 ? next : null;
};

/**
 * P2d-1: the dialog and the loop must use the same list. The selection spans pages, so the products come from
 * everything loaded so far; an id with no loaded product is still reported so it is shown (and nothing is deleted
 * that the person could not see).
 */
export function resolveBulkTargets<T extends { id?: unknown }>(
  selectedIds: string[],
  known: Map<string, T>,
): { found: T[]; missingIds: string[] } {
  const found: T[] = [];
  const missingIds: string[] = [];
  for (const id of Array.from(new Set(selectedIds))) {
    const p = known.get(id);
    if (p) found.push(p);
    else missingIds.push(id);
  }
  return { found, missingIds };
}
