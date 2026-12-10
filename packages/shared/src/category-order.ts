/**
 * The team's expected reading order for a list of categories within one arena/day:
 * 1. Age divisions first: Pra Cadet A → Pra Cadet B → Pra Cadet C → Pra Cadet → Cadet → Junior → Senior.
 * 2. Within each age division, Female (Putri) first, then Male (Putra), then Mixed.
 * 3. Within each gender, weight classes ascending with Under before Over at the same boundary
 *    (e.g. -29, -33, ..., -78, +78) -- plain `category_key` string sort put "+" before "-" (ASCII),
 *    which showed every Over class above every Under class instead -- followed by Poomsae movement
 *    in natural numeric order (e.g. Taegeuk 1, Taegeuk 3, Taegeuk 5, Taegeuk 6).
 *
 * Shared between the web session view (apps/api's RevisionReadController.session) and the PDF/XLSX
 * export pipeline (packages/export's buildExportModel) so a match's auto-assigned print number
 * (see match-numbering.ts) is identical on screen and on paper.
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

const AGE_DIVISION_ORDER: Readonly<Record<string, number>> = {
  PRA_CADET_A: 0,
  PRA_CADET_B: 1,
  PRA_CADET_C: 2,
  PRA_CADET: 3,
  CADET: 4,
  JUNIOR: 5,
  SENIOR: 6,
};

const GENDER_ORDER: Readonly<Record<string, number>> = {
  FEMALE: 0,
  MALE: 1,
  MIXED: 2,
};

function compareNum(a: number, b: number): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function ageDivisionSortKey(dims: ReadonlyMap<string, string>): number {
  return AGE_DIVISION_ORDER[dims.get('AGE_DIVISION') ?? ''] ?? Number.POSITIVE_INFINITY;
}

function genderSortKey(gender: string): number {
  return GENDER_ORDER[gender] ?? Number.POSITIVE_INFINITY;
}

function weightSortKey(dims: ReadonlyMap<string, string>): number {
  const w = dims.get('WEIGHT_CLASS');
  const m = w ? /^([-+])(\d+)$/.exec(w) : null;
  if (!m) return Number.POSITIVE_INFINITY;
  return m[1] === '-' ? Number(m[2]) : Number(m[2]) + 0.5;
}

function compareMovement(aDims: ReadonlyMap<string, string>, bDims: ReadonlyMap<string, string>): number {
  const am = aDims.get('MOVEMENT') ?? '';
  const bm = bDims.get('MOVEMENT') ?? '';
  if (am === bm) return 0;
  return am.localeCompare(bm, undefined, { numeric: true, sensitivity: 'base' });
}

export function compareCategoriesByWeightClass(
  a: { readonly categoryKey: string; readonly gender: string },
  b: { readonly categoryKey: string; readonly gender: string },
): number {
  const aDims = categoryKeyDims(a.categoryKey);
  const bDims = categoryKeyDims(b.categoryKey);

  const ageDiff = compareNum(ageDivisionSortKey(aDims), ageDivisionSortKey(bDims));
  if (ageDiff !== 0) return ageDiff;

  const aAge = aDims.get('AGE_DIVISION') ?? '';
  const bAge = bDims.get('AGE_DIVISION') ?? '';
  if (aAge !== bAge && ageDivisionSortKey(aDims) === Number.POSITIVE_INFINITY) {
    return aAge < bAge ? -1 : 1;
  }

  const aGender = a.gender || aDims.get('GENDER') || '';
  const bGender = b.gender || bDims.get('GENDER') || '';
  if (aGender !== bGender) {
    const genderDiff = compareNum(genderSortKey(aGender), genderSortKey(bGender));
    if (genderDiff !== 0) return genderDiff;
    return aGender < bGender ? -1 : 1;
  }

  const weightDiff = compareNum(weightSortKey(aDims), weightSortKey(bDims));
  if (weightDiff !== 0) return weightDiff;

  const movementDiff = compareMovement(aDims, bDims);
  if (movementDiff !== 0) return movementDiff;

  return a.categoryKey < b.categoryKey ? -1 : a.categoryKey > b.categoryKey ? 1 : 0;
}
/** Use the pool's Taeguk assignment, which may be absent on older draws. */
export function poomsaePoolMovement(
  categoryMovement: string | null,
  explanation: readonly { readonly code?: string; readonly params?: Readonly<Record<string, unknown>> }[],
): string | null {
  const movement = explanation.find((reason) => reason.code === 'POOMSAE_MOVEMENT_ASSIGNED')?.params?.[
    'movement'
  ];
  return typeof movement === 'string' ? movement : categoryMovement;
}
