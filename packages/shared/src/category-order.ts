/**
 * The team's expected reading order for a list of categories within one arena/day: age divisions
 * first (Pra Cadet A, Pra Cadet B, Pra Cadet C, Cadet, Junior, Senior), then weight classes
 * ascending with Under before Over at the same boundary (e.g. -29, -33, ..., -78, +78) -- plain
 * `category_key` string sort put "+" before "-" (ASCII), which showed every Over class above every
 * Under class instead. Shared between the web session view (apps/api's
 * RevisionReadController.session) and the PDF/XLSX export pipeline (packages/db's
 * loadExportModel) so a match's auto-assigned print number (see match-numbering.ts) is identical on
 * screen and on paper -- if the two consumers ordered categories differently, the same unedited
 * match would show a different number in each place.
 */

/** `categoryKey` is `TEMPLATE|DIM=VALUE|...` (packages/intake/src/categories.ts) — parsed
 * generically, never assuming a fixed dimension order. */
export function categoryKeyDims(categoryKey: string): ReadonlyMap<string, string> {
  const dims = new Map<string, string>();
  for (const part of categoryKey.split('|').slice(1)) {
    const eq = part.indexOf('=');
    if (eq > 0) dims.set(part.slice(0, eq), part.slice(eq + 1));
  }
  return dims;
}

function ageDivisionSortKey(dims: ReadonlyMap<string, string>): number {
  const order: Readonly<Record<string, number>> = {
    PRA_CADET_A: 0,
    PRA_CADET_B: 1,
    PRA_CADET_C: 2,
    CADET: 3,
    JUNIOR: 4,
    SENIOR: 5,
  };
  return order[dims.get('AGE_DIVISION') ?? ''] ?? Number.POSITIVE_INFINITY;
}

function weightSortKey(dims: ReadonlyMap<string, string>): number {
  const w = dims.get('WEIGHT_CLASS');
  const m = w ? /^([-+])(\d+)$/.exec(w) : null;
  if (!m) return Number.POSITIVE_INFINITY;
  return m[1] === '-' ? Number(m[2]) : Number(m[2]) + 0.5;
}

export function compareCategoriesByWeightClass(
  a: { readonly categoryKey: string; readonly gender: string },
  b: { readonly categoryKey: string; readonly gender: string },
): number {
  if (a.gender !== b.gender) {
    const genderOrder: Readonly<Record<string, number>> = { MALE: 0, FEMALE: 1 };
    const genderDifference =
      (genderOrder[a.gender] ?? Number.POSITIVE_INFINITY) -
      (genderOrder[b.gender] ?? Number.POSITIVE_INFINITY);
    if (genderDifference !== 0) return genderDifference;
    return a.gender < b.gender ? -1 : a.gender > b.gender ? 1 : 0;
  }
  const aDims = categoryKeyDims(a.categoryKey);
  const bDims = categoryKeyDims(b.categoryKey);
  const ageDivisionDifference = ageDivisionSortKey(aDims) - ageDivisionSortKey(bDims);
  if (ageDivisionDifference !== 0) return ageDivisionDifference;
  return weightSortKey(aDims) - weightSortKey(bDims);
}
